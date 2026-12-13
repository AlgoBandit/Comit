import { type CreateEvidence, createEvidenceSchema } from '@commit/core';
import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Id } from '../commitments/commitments.controller.js';
import { type AuthContext, CurrentAuth, RateLimit, ZodPipe } from '../common/http.js';
import { EvidenceService } from './evidence.service.js';

const UPLOAD_LIMIT = { name: 'evidence', limit: 30, windowSec: 3600 };

@Controller('commitments/:id/evidence')
export class EvidenceController {
  constructor(private readonly evidence: EvidenceService) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    return this.evidence.list(auth.userId, id);
  }

  @Post()
  @RateLimit(UPLOAD_LIMIT)
  create(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(createEvidenceSchema)) body: CreateEvidence,
  ) {
    return this.evidence.create(auth.userId, id, body);
  }

  @Post(':evidenceId/complete')
  @HttpCode(200)
  complete(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Param('evidenceId', Id) evidenceId: string,
  ) {
    return this.evidence.complete(auth.userId, id, evidenceId);
  }

  @Get(':evidenceId/url')
  url(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Param('evidenceId', Id) evidenceId: string,
  ) {
    return this.evidence.url(auth.userId, id, evidenceId);
  }

  @Delete(':evidenceId')
  @HttpCode(204)
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Param('evidenceId', Id) evidenceId: string,
  ) {
    return this.evidence.remove(auth.userId, id, evidenceId);
  }
}
