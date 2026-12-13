import {
  type NotificationPreferences,
  type RegisterDevice,
  registerDeviceSchema,
  updateNotificationPreferencesSchema,
} from '@commit/core';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { Id } from '../commitments/commitments.controller.js';
import { type AuthContext, CurrentAuth, ZodPipe } from '../common/http.js';
import { NotificationsService } from './notifications.service.js';

const inboxQuery = z.strictObject({ cursor: z.uuid().optional() });
const tokenBody = z.strictObject({ pushToken: registerDeviceSchema.shape.pushToken });

@Controller()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications')
  inbox(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(inboxQuery)) q: z.infer<typeof inboxQuery>,
  ) {
    return this.notifications.inbox(auth.userId, q.cursor);
  }

  @Post('notifications/read')
  @HttpCode(204)
  readAll(@CurrentAuth() auth: AuthContext) {
    return this.notifications.markRead(auth.userId);
  }

  @Post('notifications/:id/read')
  @HttpCode(204)
  read(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    return this.notifications.markRead(auth.userId, id);
  }

  @Get('notifications/preferences')
  preferences(@CurrentAuth() auth: AuthContext) {
    return this.notifications.preferences(auth.userId);
  }

  @Patch('notifications/preferences')
  updatePreferences(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(updateNotificationPreferencesSchema)) body: Partial<NotificationPreferences>,
  ) {
    return this.notifications.updatePreferences(auth.userId, body);
  }

  @Put('devices')
  @HttpCode(204)
  register(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(registerDeviceSchema)) body: RegisterDevice,
  ) {
    return this.notifications.registerDevice(auth.userId, body);
  }

  @Delete('devices')
  @HttpCode(204)
  unregister(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(tokenBody)) body: z.infer<typeof tokenBody>,
  ) {
    return this.notifications.unregisterDevice(auth.userId, body.pushToken);
  }
}
