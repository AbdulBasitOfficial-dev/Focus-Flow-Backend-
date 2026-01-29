import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TitlesController } from './titles.controller';
import { TitlesService } from './titles.service';
import { Title, TitleSchema } from './schemas/title.schema';
import { UserTitle, UserTitleSchema } from './schemas/user-title.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Title.name, schema: TitleSchema },
      { name: UserTitle.name, schema: UserTitleSchema },
    ]),
  ],
  controllers: [TitlesController],
  providers: [TitlesService],
  exports: [TitlesService],
})
export class TitlesModule {}
