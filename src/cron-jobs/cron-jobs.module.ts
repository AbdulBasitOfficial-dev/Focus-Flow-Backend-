import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CronJobsService } from './cron-jobs.service';
import { Task, TaskSchema } from '../tasks/schemas/task.schema';
import {
  DailyLog,
  DailyLogSchema,
} from '../daily-logs/schemas/daily-log.schema';
import {
  TaskScore,
  TaskScoreSchema,
} from '../task-scores/schemas/task-score.schema';
import { Streak, StreakSchema } from '../streaks/schemas/streak.schema';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Task.name, schema: TaskSchema },
      { name: DailyLog.name, schema: DailyLogSchema },
      { name: TaskScore.name, schema: TaskScoreSchema },
      { name: Streak.name, schema: StreakSchema },
    ]),
    NotificationsModule,
  ],
  providers: [CronJobsService],
  exports: [CronJobsService],
})
export class CronJobsModule {}
