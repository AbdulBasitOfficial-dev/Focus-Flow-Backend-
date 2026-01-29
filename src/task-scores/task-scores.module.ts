import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TaskScoresController } from './task-scores.controller';
import { TaskScoresService } from './task-scores.service';
import { TaskScore, TaskScoreSchema } from './schemas/task-score.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TaskScore.name, schema: TaskScoreSchema },
    ]),
  ],
  controllers: [TaskScoresController],
  providers: [TaskScoresService],
  exports: [TaskScoresService],
})
export class TaskScoresModule {}
