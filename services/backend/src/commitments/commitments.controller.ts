import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CATEGORY_KEYS,
  commentInputSchema,
  type CommitmentListQuery,
  commitmentListQuerySchema,
  createCommitmentSchema,
  dependencyInputSchema,
  pageQuerySchema,
  type TimelineQuery,
  timelineQuerySchema,
  transitionSchema,
  updateCommitmentSchema,
} from '@commit/core';
import { z } from 'zod';
import { ApiError, type AuthContext, CurrentAuth, ZodPipe } from '../common/http.js';
import { idempotent } from '../common/idempotency.js';
import { PrismaService, RedisService } from '../infra.js';
import { CommitmentsService } from './commitments.service.js';

// 404 for malformed IDs too, so probing reveals nothing.
export const Id = new ParseUUIDPipe({
  exceptionFactory: () => new ApiError(404, 'NOT_FOUND', 'Not found'),
});

@Controller('commitments')
export class CommitmentsController {
  constructor(
    private readonly commitments: CommitmentsService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(commitmentListQuerySchema)) q: CommitmentListQuery,
  ) {
    return this.commitments.list(auth.userId, q);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Headers('idempotency-key') key: string | undefined,
    @Body(new ZodPipe(createCommitmentSchema)) body: z.output<typeof createCommitmentSchema>,
  ) {
    return idempotent(this.redis, auth.userId, key, body, () =>
      this.commitments.create(auth.userId, body),
    );
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    return this.commitments.get(auth.userId, id);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(updateCommitmentSchema)) body: z.output<typeof updateCommitmentSchema>,
  ) {
    return this.commitments.update(auth.userId, id, body);
  }

  @Post(':id/transitions')
  @HttpCode(200)
  transition(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(transitionSchema)) body: z.output<typeof transitionSchema>,
  ) {
    return this.commitments.transition(auth.userId, id, body.action, body.version, body.note);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    await this.commitments.remove(auth.userId, id);
  }

  @Get(':id/events')
  events(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Query(new ZodPipe(pageQuerySchema)) q: z.output<typeof pageQuerySchema>,
  ) {
    return this.commitments.events(auth.userId, id, q);
  }

  @Get(':id/comments')
  comments(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    return this.commitments.comments(auth.userId, id);
  }

  @Post(':id/comments')
  addComment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(commentInputSchema)) body: z.output<typeof commentInputSchema>,
  ) {
    return this.commitments.addComment(auth.userId, id, body.body);
  }

  @Post(':id/dependencies')
  @HttpCode(200)
  addDependency(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(dependencyInputSchema)) body: z.output<typeof dependencyInputSchema>,
  ) {
    return this.commitments.addDependency(auth.userId, id, body.dependsOnId);
  }

  @Delete(':id/dependencies/:dependsOnId')
  removeDependency(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Param('dependsOnId', Id) dependsOnId: string,
  ) {
    return this.commitments.removeDependency(auth.userId, id, dependsOnId);
  }
}

@Controller()
export class OverviewController {
  constructor(
    private readonly commitments: CommitmentsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('dashboard')
  dashboard(@CurrentAuth() auth: AuthContext) {
    return this.commitments.dashboard(auth.userId);
  }

  @Get('timeline')
  timeline(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(timelineQuerySchema)) q: TimelineQuery,
  ) {
    return this.commitments.timeline(auth.userId, q);
  }

  @Get('categories')
  async categories(@CurrentAuth() auth: AuthContext) {
    const rows = await this.prisma.commitmentCategory.findMany({
      where: { OR: [{ ownerUserId: null }, { ownerUserId: auth.userId }] },
      select: { id: true, key: true, name: true },
    });
    const rank = (key: string) => (CATEGORY_KEYS as readonly string[]).indexOf(key);
    return { items: rows.sort((a, b) => rank(a.key) - rank(b.key)) };
  }
}
