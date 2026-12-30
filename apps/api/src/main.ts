import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { AccountsService } from './accounts.service';
import { AdminController } from './admin.controller';
import { AnimeRequestController } from './anime-request.controller';
import { AnilistClient } from './anilist.client';
import { BoardController } from './board.controller';
import { BoardService } from './board.service';
import { CatalogSyncService } from './catalog-sync.service';
import { CatalogService } from './catalog.service';
import { AuthController } from './auth.controller';
import { BadgesService } from './badges.service';
import { CutlogDatabase } from './database';
import { AnimeController } from './anime.controller';
import { QuizController } from './quiz.controller';
import { QuizService } from './quiz.service';
import { RateLimiter } from './rate-limiter.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { ProfilesController } from './profiles.controller';
import { WatchlistController } from './watchlist.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [AnimeController, AuthController, QuizController, AdminController, BoardController, AnimeRequestController, ReportsController, WatchlistController, ProfilesController],
  providers: [CutlogDatabase, RateLimiter, QuizService, CatalogService, AnilistClient, CatalogSyncService, AccountsService, BadgesService, ReviewsService, BoardService, ReportsService],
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
