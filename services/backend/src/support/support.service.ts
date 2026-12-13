import type { CreateTicket, SupportTicket, SupportTicketDetail } from '@commit/core';
import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/http.js';
import type { Prisma, SupportStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../infra.js';

const notFound = () => new ApiError(404, 'NOT_FOUND', 'Ticket not found');
const firstName = (name: string) => name.split(/\s+/)[0] ?? name;

type TicketRow = Prisma.SupportTicketGetPayload<object>;
type MessageRow = Prisma.SupportMessageGetPayload<{
  include: { admin: { select: { name: true } } };
}>;

const ticketDto = (t: TicketRow): SupportTicket => ({
  id: t.id,
  subject: t.subject,
  category: t.category as SupportTicket['category'],
  status: t.status,
  lastMessageAt: t.lastMessageAt.toISOString(),
  createdAt: t.createdAt.toISOString(),
});
const messageDto = (m: MessageRow) => ({
  id: m.id,
  fromSupport: m.adminId !== null,
  authorName: m.admin ? firstName(m.admin.name) : null,
  body: m.body,
  createdAt: m.createdAt.toISOString(),
});
const withMessages = {
  messages: { orderBy: { createdAt: 'asc' }, include: { admin: { select: { name: true } } } },
} as const;

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- user side ----------

  async create(userId: string, input: CreateTicket): Promise<SupportTicketDetail> {
    const t = await this.prisma.supportTicket.create({
      data: {
        userId,
        subject: input.subject,
        category: input.category,
        messages: { create: { body: input.message } },
      },
      include: withMessages,
    });
    return { ...ticketDto(t), messages: t.messages.map(messageDto) };
  }

  async list(userId: string): Promise<{ items: SupportTicket[] }> {
    // shortcut: newest 100 tickets, no paging; a user with more is very unlikely.
    const rows = await this.prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { lastMessageAt: 'desc' },
      take: 100,
    });
    return { items: rows.map(ticketDto) };
  }

  async get(userId: string, id: string): Promise<SupportTicketDetail> {
    const t = await this.prisma.supportTicket.findFirst({
      where: { id, userId },
      include: withMessages,
    });
    if (!t) throw notFound();
    return { ...ticketDto(t), messages: t.messages.map(messageDto) };
  }

  /** A user reply reopens a closed or pending ticket. */
  async reply(userId: string, id: string, body: string): Promise<SupportTicketDetail> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.supportTicket.updateMany({
        where: { id, userId },
        data: { status: 'open', lastMessageAt: new Date() },
      });
      if (!count) throw notFound();
      await tx.supportMessage.create({ data: { ticketId: id, body } });
    });
    return this.get(userId, id);
  }

  // ---------- admin side ----------

  async adminList(q: { status?: SupportStatus; assignee?: string }, adminId: string) {
    const where: Prisma.SupportTicketWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.assignee === 'me'
        ? { assigneeAdminId: adminId }
        : q.assignee === 'none'
          ? { assigneeAdminId: null }
          : {}),
    };
    // shortcut: newest 200 matching tickets, no paging; add a cursor when the queue is longer.
    const rows = await this.prisma.supportTicket.findMany({
      where,
      orderBy: { lastMessageAt: 'desc' },
      take: 200,
      include: {
        user: { select: { email: true } },
        assignee: { select: { id: true, name: true } },
      },
    });
    return {
      items: rows.map((t) => ({
        ...ticketDto(t),
        userId: t.userId,
        userEmail: t.user.email,
        assignee: t.assignee,
      })),
    };
  }

  async adminGet(id: string) {
    const t = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: {
        ...withMessages,
        user: { select: { id: true, email: true, status: true } },
        assignee: { select: { id: true, name: true } },
      },
    });
    if (!t) throw notFound();
    return {
      ...ticketDto(t),
      user: t.user,
      assignee: t.assignee,
      messages: t.messages.map(messageDto),
    };
  }

  /** The user gets an inbox item (and push/email through the worker), never the agent's full name. */
  async adminReply(adminId: string, id: string, input: { body: string; status: SupportStatus }) {
    await this.prisma.$transaction(async (tx) => {
      const t = await tx.supportTicket.findUnique({
        where: { id },
        select: { userId: true, subject: true },
      });
      if (!t) throw notFound();
      await tx.supportMessage.create({ data: { ticketId: id, adminId, body: input.body } });
      await tx.supportTicket.update({
        where: { id },
        data: { status: input.status, lastMessageAt: new Date() },
      });
      await tx.notification.create({
        data: {
          userId: t.userId,
          type: 'support_reply',
          title: 'Support replied',
          body: t.subject,
        },
      });
    });
    return this.adminGet(id);
  }

  async adminUpdate(
    id: string,
    input: { status?: SupportStatus; assigneeAdminId?: string | null },
  ) {
    if (input.assigneeAdminId) {
      const a = await this.prisma.adminUser.findUnique({ where: { id: input.assigneeAdminId } });
      if (!a || a.disabledAt || !['owner', 'support'].includes(a.role))
        throw new ApiError(400, 'INVALID_ASSIGNEE', 'That admin cannot take support tickets');
    }
    const { count } = await this.prisma.supportTicket.updateMany({ where: { id }, data: input });
    if (!count) throw notFound();
    return this.adminGet(id);
  }
}
