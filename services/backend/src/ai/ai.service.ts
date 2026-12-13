import {
  type AiUsage,
  type AssistantInput,
  type CaptureInput,
  type CaptureJob,
  checkSuggestion,
  commitmentListQuerySchema,
  localDate,
  type Suggestion,
} from '@commit/core';
import { aiPeriod, limitsOf } from '../billing/entitlements.js';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { CommitmentsService } from '../commitments/commitments.service.js';
import { ApiError } from '../common/http.js';
import { CONFIG, type Config } from '../config.js';
import type { CaptureJob as CaptureRow } from '../generated/prisma/client.js';
import { PrismaService } from '../infra.js';
import { AI_PROVIDER, type AiProvider, type AssistantTool } from './ai.provider.js';

export const CAPTURE_QUEUE = 'capture';
const period = aiPeriod;
const unavailable = () =>
  new ApiError(503, 'AI_UNAVAILABLE', 'AI features are not configured on this server');

/** BullMQ needs its own connection with no per-command retry limit. */
export const queueConnection = (config: Config) =>
  new Redis(config.REDIS_URL, { maxRetriesPerRequest: null });

@Injectable()
export class AiService implements OnModuleDestroy {
  private readonly log = new Logger(AiService.name);
  private readonly queue: Queue;
  private readonly queueRedis: ReturnType<typeof queueConnection>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly commitments: CommitmentsService,
    @Inject(CONFIG) config: Config,
    @Inject(AI_PROVIDER) private readonly ai: AiProvider | null,
  ) {
    this.queueRedis = queueConnection(config);
    this.queue = new Queue(CAPTURE_QUEUE, { connection: this.queueRedis });
  }

  async onModuleDestroy() {
    await this.queue.close();
    this.queueRedis.disconnect(); // BullMQ never closes a connection it was handed
  }

  // ---------- Usage ----------

  async usage(userId: string): Promise<AiUsage> {
    const row = await this.prisma.aiUsage.findUnique({
      where: { userId_period: { userId, period: period() } },
    });
    return {
      period: period(),
      used: row?.ops ?? 0,
      limit: (await limitsOf(this.prisma, userId)).aiOpsPerMonth,
      available: this.ai !== null,
    };
  }

  /** Atomic: two parallel requests can never both take the last operation. */
  private async reserve(userId: string): Promise<string> {
    const p = period();
    const limit = (await limitsOf(this.prisma, userId)).aiOpsPerMonth;
    const rows = await this.prisma.$queryRaw<{ ops: number }[]>`
      INSERT INTO ai_usage (user_id, period, ops) VALUES (${userId}::uuid, ${p}, 1)
      ON CONFLICT (user_id, period) DO UPDATE SET ops = ai_usage.ops + 1 WHERE ai_usage.ops < ${limit}
      RETURNING ops`;
    if (!rows.length) {
      throw new ApiError(
        403,
        'PLAN_LIMIT_AI_OPS',
        'You have used all AI operations for this month',
      );
    }
    return p;
  }

  /** A failed operation is given back: the user pays only for results. */
  private async refund(userId: string, p: string) {
    await this.prisma.$executeRaw`
      UPDATE ai_usage SET ops = ops - 1 WHERE user_id = ${userId}::uuid AND period = ${p} AND ops > 0`;
  }

  // ---------- Capture ----------

  async capture(userId: string, input: CaptureInput): Promise<CaptureJob> {
    if (!this.ai) throw unavailable();
    const p = await this.reserve(userId);
    const job = await this.prisma.captureJob.create({
      data: { ownerUserId: userId, source: input.source, inputText: input.text },
    });
    try {
      await this.queue.add(
        'extract',
        { id: job.id },
        { jobId: job.id, removeOnComplete: true, removeOnFail: 1000 },
      );
    } catch (err) {
      this.log.error({ err, jobId: job.id }, 'could not enqueue capture job');
      await this.finish(job.id, { status: 'failed', errorCode: 'QUEUE_UNAVAILABLE' });
      await this.refund(userId, p);
      throw new ApiError(503, 'QUEUE_UNAVAILABLE', 'Capture is temporarily unavailable');
    }
    return toDto(job);
  }

  async captureJob(userId: string, id: string): Promise<CaptureJob> {
    const job = await this.prisma.captureJob.findFirst({ where: { id, ownerUserId: userId } });
    if (!job) throw new ApiError(404, 'NOT_FOUND', 'Not found');
    return toDto(job);
  }

  /** Runs in the worker. Safe to call twice: only a queued job is claimed. */
  async processCapture(id: string): Promise<void> {
    const { count } = await this.prisma.captureJob.updateMany({
      where: { id, status: 'queued' },
      data: { status: 'running' },
    });
    if (!count) return;
    const job = await this.prisma.captureJob.findUniqueOrThrow({ where: { id } });
    const text = job.inputText ?? '';
    try {
      if (!this.ai) throw new Error('AI_UNAVAILABLE');
      const tz = await this.commitments.viewerTz(job.ownerUserId);
      const raw = await this.ai.extract(text, { today: localDate(new Date(), tz), timezone: tz });
      const kept = raw.suggestions
        .map((s) => checkSuggestion(s, text))
        .filter((s): s is Suggestion => s !== null);
      await this.finish(id, {
        status: 'succeeded',
        suggestions: kept,
        rejected: raw.suggestions.length - kept.length,
      });
    } catch (err) {
      // Never log the user's text; the error object from the SDK holds no input.
      this.log.warn(
        { jobId: id, err: err instanceof Error ? err.message : 'unknown' },
        'capture failed',
      );
      await this.finish(id, { status: 'failed', errorCode: 'AI_FAILED' });
      await this.refund(job.ownerUserId, period(job.createdAt));
    }
  }

  private finish(
    id: string,
    data: {
      status: 'succeeded' | 'failed';
      suggestions?: Suggestion[];
      rejected?: number;
      errorCode?: string;
    },
  ) {
    return this.prisma.captureJob.update({
      where: { id },
      data: { ...data, inputText: null, finishedAt: new Date() }, // the text is not kept
    });
  }

  // ---------- Assistant ----------

  async assistant(userId: string, input: AssistantInput): Promise<{ reply: string }> {
    if (!this.ai) throw unavailable();
    const p = await this.reserve(userId);
    const tz = await this.commitments.viewerTz(userId);
    const system = `You are COMMIT's assistant. You help the user understand their own commitments. Today is ${localDate(new Date(), tz)} in ${tz}.`;
    try {
      return { reply: await this.ai.chat(system, input.messages, this.tools(userId)) };
    } catch (err) {
      this.log.warn({ err: err instanceof Error ? err.message : 'unknown' }, 'assistant failed');
      await this.refund(userId, p);
      throw new ApiError(502, 'AI_FAILED', 'The assistant could not answer. Try again.');
    }
  }

  /** Read-only, and every call is scoped to the signed-in user by the same service the API uses. */
  private tools(userId: string): AssistantTool[] {
    const brief = (c: Awaited<ReturnType<CommitmentsService['get']>>) => ({
      id: c.id,
      title: c.title,
      direction: c.direction,
      state: `${c.agreementState}/${c.fulfillmentState}`,
      deadline: c.deadline,
      deadlineCondition: c.deadlineCondition,
      amount: c.amount,
      people: [...c.responsible, ...c.beneficiaries].map((p) => ('self' in p ? 'me' : p.name)),
    });
    const nullable = (values: string[]) => ({ type: ['string', 'null'], enum: [...values, null] });
    return [
      {
        name: 'list_commitments',
        description: "Search the user's commitments. Returns at most 50.",
        parameters: {
          type: 'object',
          properties: {
            status: nullable(['active', 'completed', 'cancelled', 'archived', 'all']),
            deadline: nullable(['overdue', 'due_today', 'upcoming', 'none']),
            direction: nullable(['mine', 'theirs']),
            q: {
              type: ['string', 'null'],
              description: 'words in the title, details or a person name',
            },
          },
          required: ['status', 'deadline', 'direction', 'q'],
          additionalProperties: false,
        },
        run: async (args) => {
          const a = args as Record<string, string | null>;
          const query = commitmentListQuerySchema.parse(
            Object.fromEntries(Object.entries(a).filter(([, v]) => v !== null)),
          );
          const page = await this.commitments.list(userId, query);
          return page.items.map((c) => brief({ ...c, dependsOn: [], blocks: [] }));
        },
      },
      {
        name: 'get_commitment',
        description: 'One commitment by id, with what it waits on.',
        parameters: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
          additionalProperties: false,
        },
        run: async (args) => {
          const c = await this.commitments.get(userId, String((args as { id: unknown }).id));
          return {
            ...brief(c),
            details: c.description,
            conditions: c.conditions,
            waitsOn: c.dependsOn.map((d) => d.title),
          };
        },
      },
      {
        name: 'get_overview',
        description:
          'Counts of active, overdue and due-today commitments, and money owed each way.',
        parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
        run: async () => {
          const d = await this.commitments.dashboard(userId);
          return { counts: d.counts, money: d.money };
        },
      },
    ];
  }
}

function toDto(j: CaptureRow): CaptureJob {
  return {
    id: j.id,
    status: j.status,
    source: j.source,
    suggestions: j.suggestions as Suggestion[],
    rejected: j.rejected,
    errorCode: j.errorCode,
    createdAt: j.createdAt.toISOString(),
  };
}
