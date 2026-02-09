import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { MilestonesService } from './milestones.service';
import { CreateMilestoneDto, UpdateMilestoneDto } from './dto';
import { CurrentUser } from '../auth/decorators';

@Controller('milestones')
export class MilestonesController {
  constructor(private readonly milestonesService: MilestonesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser('userId') userId: string,
    @Body() createMilestoneDto: CreateMilestoneDto,
  ) {
    return this.milestonesService.create(userId, createMilestoneDto);
  }

  @Get()
  findAll(@CurrentUser('userId') userId: string) {
    return this.milestonesService.findAllByUser(userId);
  }

  @Get('achieved')
  getAchieved(@CurrentUser('userId') userId: string) {
    return this.milestonesService.getAchievedMilestones(userId);
  }

  @Get('pending')
  getPending(@CurrentUser('userId') userId: string) {
    return this.milestonesService.getPendingMilestones(userId);
  }

  @Get('task/:taskId')
  findByTask(
    @CurrentUser('userId') userId: string,
    @Param('taskId') taskId: string,
  ) {
    return this.milestonesService.findByTask(userId, taskId);
  }

  @Post('task/:taskId/generate-defaults')
  @HttpCode(HttpStatus.CREATED)
  async generateDefaultMilestones(
    @CurrentUser('userId') userId: string,
    @Param('taskId') taskId: string,
  ) {
    // Get task details for generating milestones
    const task = await this.milestonesService.getTaskForMilestones(
      userId,
      taskId,
    );
    const milestones = await this.milestonesService.createDefaultMilestones(
      userId,
      taskId,
      task.title,
    );
    return {
      message: `Generated ${milestones.length} default milestones for task`,
      milestones,
    };
  }

  @Get(':id')
  findOne(
    @Param('id') milestoneId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.milestonesService.findOne(milestoneId, userId);
  }

  @Patch(':id')
  update(
    @Param('id') milestoneId: string,
    @CurrentUser('userId') userId: string,
    @Body() updateMilestoneDto: UpdateMilestoneDto,
  ) {
    return this.milestonesService.update(
      milestoneId,
      userId,
      updateMilestoneDto,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(
    @Param('id') milestoneId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.milestonesService.remove(milestoneId, userId);
  }
}
