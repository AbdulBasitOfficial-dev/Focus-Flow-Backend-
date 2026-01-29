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
import { TasksService } from './tasks.service';
import { CreateTaskDto, UpdateTaskDto } from './dto';
import { CurrentUser } from '../auth/decorators';

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser('userId') userId: string,
    @Body() createTaskDto: CreateTaskDto,
  ) {
    return this.tasksService.create(userId, createTaskDto);
  }

  @Get()
  findAll(@CurrentUser('userId') userId: string) {
    return this.tasksService.findAllByUser(userId);
  }

  @Get('active')
  findActive(@CurrentUser('userId') userId: string) {
    return this.tasksService.findActiveByUser(userId);
  }

  @Get(':id')
  findOne(@Param('id') taskId: string, @CurrentUser('userId') userId: string) {
    return this.tasksService.findOne(taskId, userId);
  }

  @Patch(':id')
  update(
    @Param('id') taskId: string,
    @CurrentUser('userId') userId: string,
    @Body() updateTaskDto: UpdateTaskDto,
  ) {
    return this.tasksService.update(taskId, userId, updateTaskDto);
  }

  @Patch(':id/toggle')
  toggleActive(
    @Param('id') taskId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.tasksService.toggleActive(taskId, userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(@Param('id') taskId: string, @CurrentUser('userId') userId: string) {
    return this.tasksService.remove(taskId, userId);
  }
}
