import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Title, TitleDocument } from './schemas/title.schema';
import { UserTitle, UserTitleDocument } from './schemas/user-title.schema';
import { CreateTitleDto, UpdateTitleDto } from './dto';

export interface TitleAwardResult {
  awarded: boolean;
  title?: {
    id: string;
    name: string;
    icon: string;
    minPoints: number;
    description: string;
  };
  previousTitle?: {
    name: string;
    icon: string;
  };
  isNewTitle: boolean;
}

export interface UserTitleInfo {
  currentTitle: UserTitle | null;
  allTitles: UserTitle[];
  nextTitle: Title | null;
  pointsToNextTitle: number;
}

@Injectable()
export class TitlesService {
  private readonly logger = new Logger(TitlesService.name);

  constructor(
    @InjectModel(Title.name) private titleModel: Model<TitleDocument>,
    @InjectModel(UserTitle.name)
    private userTitleModel: Model<UserTitleDocument>,
  ) {}

  /**
   * Assign a title to user if they're eligible based on total points
   * Returns info about newly awarded title if applicable
   */
  async assignTitleIfEligible(
    userId: string,
    totalPoints: number,
    taskId?: string,
  ): Promise<TitleAwardResult> {
    const userObjectId = new Types.ObjectId(userId);

    // Find the highest title the user qualifies for
    const eligibleTitle = await this.titleModel
      .findOne({ minPoints: { $lte: totalPoints } })
      .sort({ minPoints: -1 })
      .exec();

    if (!eligibleTitle) {
      return { awarded: false, isNewTitle: false };
    }

    // Check if user already has this title
    const existingUserTitle = await this.userTitleModel
      .findOne({
        userId: userObjectId,
        titleId: eligibleTitle._id,
      })
      .exec();

    if (existingUserTitle) {
      // User already has this title
      return { awarded: false, isNewTitle: false };
    }

    // Get current active title for comparison
    const currentActiveTitle = await this.userTitleModel
      .findOne({ userId: userObjectId, isActive: true })
      .exec();

    // Deactivate all current titles
    await this.userTitleModel.updateMany(
      { userId: userObjectId },
      { isActive: false },
    );

    // Award new title
    const newUserTitle = await this.userTitleModel.create({
      userId: userObjectId,
      titleId: eligibleTitle._id,
      titleName: eligibleTitle.name,
      pointsAtAward: totalPoints,
      awardedAt: new Date(),
      isActive: true,
      icon: eligibleTitle.icon,
      ...(taskId && { taskId: new Types.ObjectId(taskId) }),
    });

    this.logger.log(`Awarded title "${eligibleTitle.name}" to user ${userId}`);

    return {
      awarded: true,
      title: {
        id: eligibleTitle._id.toString(),
        name: eligibleTitle.name,
        icon: eligibleTitle.icon || '',
        minPoints: eligibleTitle.minPoints,
        description: eligibleTitle.description || '',
      },
      previousTitle: currentActiveTitle
        ? {
            name: currentActiveTitle.titleName,
            icon: currentActiveTitle.icon || '',
          }
        : undefined,
      isNewTitle: true,
    };
  }

  /**
   * Get all titles earned by a user
   */
  async getUserTitles(userId: string): Promise<UserTitle[]> {
    return this.userTitleModel
      .find({ userId: new Types.ObjectId(userId) })
      .populate('titleId')
      .sort({ awardedAt: -1 })
      .exec();
  }

  /**
   * Get user's current active title
   */
  async getCurrentTitle(userId: string): Promise<UserTitle | null> {
    return this.userTitleModel
      .findOne({ userId: new Types.ObjectId(userId), isActive: true })
      .populate('titleId')
      .exec();
  }

  /**
   * Set a specific title as active for the user
   */
  async setActiveTitle(
    userId: string,
    userTitleId: string,
  ): Promise<UserTitle> {
    const userObjectId = new Types.ObjectId(userId);

    // Verify the title belongs to the user
    const userTitle = await this.userTitleModel.findById(userTitleId).exec();
    if (!userTitle || userTitle.userId.toString() !== userId) {
      throw new NotFoundException('Title not found');
    }

    // Deactivate all titles
    await this.userTitleModel.updateMany(
      { userId: userObjectId },
      { isActive: false },
    );

    // Activate the selected title
    const updatedTitle = await this.userTitleModel
      .findByIdAndUpdate(userTitleId, { isActive: true }, { new: true })
      .exec();

    return updatedTitle!;
  }

  /**
   * Get comprehensive title info for dashboard
   */
  async getUserTitleInfo(userId: string, currentPoints: number): Promise<any> {
    const currentUserTitle = await this.getCurrentTitle(userId);
    const allUserTitles = await this.getUserTitles(userId);
    const nextTitle = await this.getNextTitle(currentPoints);

    // Get all system titles for the ladder
    const allSystemTitles = await this.titleModel
      .find()
      .sort({ minPoints: 1 })
      .exec();

    // Get titles that come after current points (for the next steps ladder)
    const nextTitles = await this.titleModel
      .find({ minPoints: { $gt: currentPoints } })
      .sort({ minPoints: 1 })
      .limit(5)
      .exec();

    const pointsToNextTitle = nextTitle
      ? nextTitle.minPoints - currentPoints
      : 0;

    // Transform currentTitle to include minPoints from the populated titleId
    let flattenedCurrentTitle: any = null;
    if (currentUserTitle) {
      const doc = currentUserTitle as any;
      const populatedTitle = doc.titleId as any;
      flattenedCurrentTitle = {
        _id: doc._id,
        userId: doc.userId,
        titleId: populatedTitle?._id || doc.titleId,
        titleName: doc.titleName,
        icon: doc.icon || populatedTitle?.icon || '🏆',
        minPoints: populatedTitle?.minPoints || 0,
        description: populatedTitle?.description || '',
        pointsAtAward: doc.pointsAtAward,
        awardedAt: doc.awardedAt,
        isActive: doc.isActive,
      };
    }

    // Transform nextTitles for the ladder
    const formattedNextTitles = nextTitles.map((title: any) => ({
      _id: title._id,
      titleName: title.name,
      icon: title.icon || '🏆',
      minPoints: title.minPoints,
      description: title.description || '',
    }));

    return {
      currentTitle: flattenedCurrentTitle,
      allTitles: allUserTitles,
      allSystemTitles: allSystemTitles.map((t: any) => ({
        _id: t._id,
        titleName: t.name,
        icon: t.icon || '🏆',
        minPoints: t.minPoints,
        description: t.description || '',
      })),
      nextTitle: nextTitle
        ? {
            _id: (nextTitle as any)._id,
            titleName: nextTitle.name,
            icon: nextTitle.icon || '🏆',
            minPoints: nextTitle.minPoints,
            description: nextTitle.description || '',
          }
        : null,
      nextTitles: formattedNextTitles,
      pointsToNextTitle,
      points: currentPoints,
    };
  }

  // ============ System Title Management ============

  async create(createTitleDto: CreateTitleDto): Promise<Title> {
    const existingTitle = await this.titleModel
      .findOne({ name: createTitleDto.name })
      .exec();

    if (existingTitle) {
      throw new ConflictException('Title with this name already exists');
    }

    return this.titleModel.create(createTitleDto);
  }

  async findAll(): Promise<Title[]> {
    return this.titleModel.find().sort({ minPoints: 1 }).exec();
  }

  async findOne(titleId: string): Promise<Title> {
    const title = await this.titleModel.findById(titleId).exec();

    if (!title) {
      throw new NotFoundException('Title not found');
    }

    return title;
  }

  async update(
    titleId: string,
    updateTitleDto: UpdateTitleDto,
  ): Promise<Title> {
    await this.findOne(titleId);

    if (updateTitleDto.name) {
      const existingTitle = await this.titleModel
        .findOne({ name: updateTitleDto.name, _id: { $ne: titleId } })
        .exec();

      if (existingTitle) {
        throw new ConflictException('Title with this name already exists');
      }
    }

    const updatedTitle = await this.titleModel
      .findByIdAndUpdate(titleId, updateTitleDto, { new: true })
      .exec();

    return updatedTitle!;
  }

  async remove(titleId: string): Promise<{ message: string }> {
    await this.findOne(titleId);
    await this.titleModel.findByIdAndDelete(titleId).exec();
    return { message: 'Title deleted successfully' };
  }

  async getTitleForPoints(points: number): Promise<Title | null> {
    return this.titleModel
      .findOne({ minPoints: { $lte: points } })
      .sort({ minPoints: -1 })
      .exec();
  }

  async getNextTitle(currentPoints: number): Promise<Title | null> {
    return this.titleModel
      .findOne({ minPoints: { $gt: currentPoints } })
      .sort({ minPoints: 1 })
      .exec();
  }

  /**
   * Seed system titles including DSA-specific ones
   */
  async seedDefaultTitles(): Promise<Title[]> {
    const defaultTitles = [
      {
        name: 'Beginner',
        minPoints: 0,
        icon: '🌱',
        description: 'Just getting started on your journey',
      },
      {
        name: 'Apprentice',
        minPoints: 100,
        icon: '📚',
        description: 'Learning the fundamentals',
      },
      {
        name: 'DSA Grinder',
        minPoints: 500,
        icon: '⚙️',
        description: 'Dedicated to data structures and algorithms',
      },
      {
        name: 'Algorithm Warrior',
        minPoints: 1000,
        icon: '⚔️',
        description: 'Conquering complex algorithms',
      },
      {
        name: 'Code Master',
        minPoints: 2000,
        icon: '🏆',
        description: 'Mastering the art of coding',
      },
      {
        name: 'Elite Developer',
        minPoints: 3500,
        icon: '👑',
        description: 'Among the best developers',
      },
      {
        name: 'Legend',
        minPoints: 5000,
        icon: '🔥',
        description: 'Legendary status achieved',
      },
      {
        name: 'Grandmaster',
        minPoints: 7500,
        icon: '💎',
        description: 'Ultimate mastery of all skills',
      },
      {
        name: 'Champion',
        minPoints: 10000,
        icon: '🏅',
        description: 'The pinnacle of achievement',
      },
    ];

    const createdTitles: Title[] = [];

    for (const titleData of defaultTitles) {
      const existing = await this.titleModel
        .findOne({ name: titleData.name })
        .exec();

      if (!existing) {
        const title = await this.titleModel.create(titleData);
        createdTitles.push(title);
        this.logger.log(`Created system title: ${titleData.name}`);
      }
    }

    return createdTitles;
  }
}
