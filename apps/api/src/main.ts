import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { AccountsService } from './auth/accounts.service';
import { AdminController } from './anime/admin.controller';
import { AnimeRequestController } from './anime/anime-request.controller';
import { AnilistClient } from './anime/anilist.client';
import { BoardController } from './board/board.controller';
import { BoardService } from './board/board.service';
import { CatalogSyncService } from './anime/catalog-sync.service';
import { CatalogService } from './anime/catalog.service';
import { AuthController } from './auth/auth.controller';
import { BadgesService } from './quiz/badges.service';
import { CutlogDatabase } from './common/database';
import { AnimeController } from './anime/anime.controller';
import { QuizController } from './quiz/quiz.controller';
import { QuizService } from './quiz/quiz.service';
import { RateLimiter } from './common/rate-limiter.service';
import { ReportsController } from './board/reports.controller';
import { ReportsService } from './board/reports.service';
import { BackupController } from './backup/backup.controller';
import { BackupService } from './backup/backup.service';
import { EmailCodesService } from './auth/email-codes.service';
import { MailService } from './auth/mail.service';
import { ProfilesController } from './auth/profiles.controller';
import { WatchlistController } from './anime/watchlist.controller';
import { WorldcupPhotosController } from './worldcups/worldcup-photos.controller';
import { WorldcupPhotosService } from './worldcups/worldcup-photos.service';
import { WorldcupPicksController } from './worldcups/worldcup-picks.controller';
import { WorldcupPicksService } from './worldcups/worldcup-picks.service';
import { WorldcupsController } from './worldcups/worldcups.controller';
import { WorldcupsService } from './worldcups/worldcups.service';
import { TiersController } from './tiers/tiers.controller';
import { TiersService } from './tiers/tiers.service';
import { ReviewsService } from './reviews/reviews.service';

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [AnimeController, AuthController, QuizController, AdminController, BoardController, AnimeRequestController, ReportsController, WatchlistController, ProfilesController, BackupController, WorldcupsController, WorldcupPhotosController, WorldcupPicksController, TiersController],
  providers: [CutlogDatabase, RateLimiter, MailService, EmailCodesService, QuizService, CatalogService, AnilistClient, CatalogSyncService, AccountsService, BadgesService, ReviewsService, BoardService, ReportsService, BackupService, WorldcupsService, WorldcupPhotosService, WorldcupPicksService, TiersService],
})
export class AppModule {}

async function bootstrap() {
  if (existsSync('.env')) loadEnvFile();
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 4000);
  const host = process.env.API_HOST || '127.0.0.1';
  await app.listen(port, host);
  console.log(`Cutlog API listening on http://${host}:${port}/api`);
}

if (require.main === module) {
  bootstrap().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
