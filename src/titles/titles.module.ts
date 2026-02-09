import { Module, OnModuleInit, Logger } from '@nestjs/common';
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
export class TitlesModule implements OnModuleInit {
  private readonly logger = new Logger(TitlesModule.name);

  constructor(private readonly titlesService: TitlesService) {}

  async onModuleInit() {
    try {
      // Check if system titles exist, if not seed them
      const existingTitles = await this.titlesService.findAll();
      if (existingTitles.length === 0) {
        this.logger.log('No system titles found. Seeding default titles...');
        const seededTitles = await this.titlesService.seedDefaultTitles();
        this.logger.log(
          `Successfully seeded ${seededTitles.length} default titles`,
        );
      } else {
        this.logger.log(
          `Found ${existingTitles.length} existing system titles`,
        );
      }
    } catch (error) {
      this.logger.warn(`Failed to seed titles: ${error.message}`);
    }
  }
}
