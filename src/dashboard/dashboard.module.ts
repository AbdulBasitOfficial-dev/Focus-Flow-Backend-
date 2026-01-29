import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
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
import {
  Milestone,
  MilestoneSchema,
} from '../milestones/schemas/milestone.schema';
import {
  UserTitle,
  UserTitleSchema,
} from '../titles/schemas/user-title.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Task.name, schema: TaskSchema },
      { name: DailyLog.name, schema: DailyLogSchema },
      { name: TaskScore.name, schema: TaskScoreSchema },
      { name: Streak.name, schema: StreakSchema },
      { name: Milestone.name, schema: MilestoneSchema },
      { name: UserTitle.name, schema: UserTitleSchema },
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
