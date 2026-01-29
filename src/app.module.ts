import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UserModule } from './user/user.module';
import { AuthModule } from './auth/auth.module';
import { TasksModule } from './tasks/tasks.module';
import { DailyLogsModule } from './daily-logs/daily-logs.module';
import { TaskScoresModule } from './task-scores/task-scores.module';
import { StreaksModule } from './streaks/streaks.module';
import { MilestonesModule } from './milestones/milestones.module';
import { TitlesModule } from './titles/titles.module';
import { ScoreEngineModule } from './score-engine/score-engine.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { NotificationsModule } from './notifications/notifications.module';
import { CronJobsModule } from './cron-jobs/cron-jobs.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ScheduleModule.forRoot(),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        uri: configService.get<string>('MONGO_URI'),
      }),
      inject: [ConfigService],
    }),
    AuthModule,
    UserModule,
    TasksModule,
    DailyLogsModule,
    TaskScoresModule,
    StreaksModule,
    MilestonesModule,
    TitlesModule,
    ScoreEngineModule,
    DashboardModule,
    NotificationsModule,
    CronJobsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
