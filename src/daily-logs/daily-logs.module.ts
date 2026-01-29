import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DailyLogsController } from './daily-logs.controller';
import { DailyLogsService } from './daily-logs.service';
import { DailyLog, DailyLogSchema } from './schemas/daily-log.schema';
import { TasksModule } from '../tasks/tasks.module';
import { TaskScoresModule } from '../task-scores/task-scores.module';
import { StreaksModule } from '../streaks/streaks.module';
import { ScoreEngineModule } from '../score-engine/score-engine.module';
import { MilestonesModule } from '../milestones/milestones.module';
import { TitlesModule } from '../titles/titles.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DailyLog.name, schema: DailyLogSchema },
    ]),
    TasksModule,
    TaskScoresModule,
    StreaksModule,
    ScoreEngineModule,
    MilestonesModule,
    TitlesModule,
    NotificationsModule,
  ],
  controllers: [DailyLogsController],
  providers: [DailyLogsService],
  exports: [DailyLogsService],
})
export class DailyLogsModule {}
