import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  type Contact,
  type ContactInput,
  contactInputSchema,
  type ContactUpdate,
  contactUpdateSchema,
  commitmentListQuerySchema,
} from '@commit/core';
import { z } from 'zod';
import { ApiError, type AuthContext, CurrentAuth, ZodPipe } from '../common/http.js';
import { PrismaService } from '../infra.js';
import { Id } from './commitments.controller.js';
import { CommitmentsService } from './commitments.service.js';

const contactCommitmentsQuery = commitmentListQuerySchema.omit({ contactId: true });
const notFound = () => new ApiError(404, 'NOT_FOUND', 'Person not found');

@Controller('contacts')
export class ContactsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commitments: CommitmentsService,
  ) {}

  @Get()
  async list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(z.strictObject({ q: z.string().trim().max(100).optional() })))
    query: { q?: string },
  ) {
    const rows = await this.prisma.contact.findMany({
      where: {
        ownerUserId: auth.userId,
        deletedAt: null,
        ...(query.q && { displayName: { contains: query.q, mode: 'insensitive' } }),
      },
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      take: 1000, // shortcut: no paging; revisit if people lists grow past this
    });
    return { items: await this.withCounts(auth.userId, rows) };
  }

  @Post()
  async create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(contactInputSchema)) body: ContactInput,
  ) {
    const row = await this.prisma.contact.create({ data: { ...body, ownerUserId: auth.userId } });
    return (await this.withCounts(auth.userId, [row]))[0];
  }

  @Get(':id')
  async get(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    return (await this.withCounts(auth.userId, [await this.owned(auth.userId, id)]))[0];
  }

  @Patch(':id')
  async update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(contactUpdateSchema)) body: ContactUpdate,
  ) {
    const { count } = await this.prisma.contact.updateMany({
      where: { id, ownerUserId: auth.userId, deletedAt: null },
      data: body,
    });
    if (!count) throw notFound();
    return this.get(auth, id);
  }

  /** Soft delete: past commitments keep the name. The person can no longer be picked for new ones. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    const { count } = await this.prisma.contact.updateMany({
      where: { id, ownerUserId: auth.userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (!count) throw notFound();
  }

  @Get(':id/commitments')
  async commitmentsOf(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Query(new ZodPipe(contactCommitmentsQuery)) q: z.output<typeof contactCommitmentsQuery>,
  ) {
    await this.owned(auth.userId, id);
    return this.commitments.list(auth.userId, { ...q, contactId: id });
  }

  private async owned(userId: string, id: string) {
    const row = await this.prisma.contact.findFirst({
      where: { id, ownerUserId: userId, deletedAt: null },
    });
    if (!row) throw notFound();
    return row;
  }

  private async withCounts(
    userId: string,
    rows: Awaited<ReturnType<PrismaService['contact']['findMany']>>,
  ): Promise<Contact[]> {
    const counts = rows.length
      ? await this.prisma.commitmentParticipant.groupBy({
          by: ['contactId', 'role'],
          where: {
            contactId: { in: rows.map((r) => r.id) },
            commitment: {
              ownerUserId: userId,
              agreementState: { not: 'cancelled' },
              fulfillmentState: { not: 'completed' },
            },
          },
          _count: { _all: true },
        })
      : [];
    const count = (id: string, role: 'responsible' | 'beneficiary') =>
      counts.find((c) => c.contactId === id && c.role === role)?._count._all ?? 0;
    return rows.map((r) => ({
      id: r.id,
      displayName: r.displayName,
      email: r.email,
      phone: r.phone,
      notes: r.notes,
      relationship: r.relationship as Contact['relationship'],
      activeTheyOwe: count(r.id, 'responsible'),
      activeIOwe: count(r.id, 'beneficiary'),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }
}
