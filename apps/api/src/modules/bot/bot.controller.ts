import { Public } from '@common/decorators/public';
import { TelegramService } from '@external/telegram/telegram.service';
import { Body, Controller, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'crypto';

const MINI_APP_HINT = 'Откройте мини-приложение, чтобы посмотреть облигации.';

@Controller('bot')
export class BotController {
  constructor(
    private telegram: TelegramService,
    private config: ConfigService
  ) {}

  @Public()
  @Post()
  public async handleMessage(
    @Body() body: { message?: { chat?: { id?: number } } },
    @Headers('x-telegram-bot-api-secret-token') header?: string
  ) {
    if (!this.webhookAllowed(header)) throw new UnauthorizedException();
    const chatId = body.message?.chat?.id;
    if (!chatId) {
      return;
    }
    try {
      await this.telegram.sendMessage(chatId, MINI_APP_HINT);
    } catch (error) {
      console.error(error);
    }
  }

  private webhookAllowed(header?: string): boolean {
    const secret = this.config.get<string>('TELEGRAM_WEBHOOK_SECRET');
    if (!secret) return this.config.get('NODE_ENV') === 'development';
    if (typeof header !== 'string' || !header) return false;
    const expected = createHash('sha256').update(secret).digest();
    const received = createHash('sha256').update(header).digest();
    return timingSafeEqual(expected, received);
  }
}
