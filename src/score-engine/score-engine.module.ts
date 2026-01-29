import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScoreEngineService } from './score-engine.service';
import {
  TaskScore,
  TaskScoreSchema,
} from '../task-scores/schemas/task-score.schema';
import {
  FocusFlowUser,
  FocusFlowUserSchema,
} from '../user/schemas/focus-flow-user.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TaskScore.name, schema: TaskScoreSchema },
      { name: FocusFlowUser.name, schema: FocusFlowUserSchema },
    ]),
  ],
  providers: [ScoreEngineService],
  exports: [ScoreEngineService],
})
export class ScoreEngineModule {}
