import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Task, TaskDocument } from './schemas/task.schema';
import { CreateTaskDto, UpdateTaskDto } from './dto';

@Injectable()
export class TasksService {
  constructor(@InjectModel(Task.name) private taskModel: Model<TaskDocument>) {}

  async create(userId: string, createTaskDto: CreateTaskDto): Promise<Task> {
    const task = await this.taskModel.create({
      ...createTaskDto,
      userId: new Types.ObjectId(userId),
    });
    return task;
  }

  async findAllByUser(userId: string): Promise<Task[]> {
    return this.taskModel.find({ userId: new Types.ObjectId(userId) }).exec();
  }

  async findActiveByUser(userId: string): Promise<Task[]> {
    return this.taskModel
      .find({ userId: new Types.ObjectId(userId), isActive: true })
      .exec();
  }

  async findOne(taskId: string, userId: string): Promise<Task> {
    const task = await this.taskModel.findById(taskId).exec();
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.userId.toString() !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }
    return task;
  }

  async update(
    taskId: string,
    userId: string,
    updateTaskDto: UpdateTaskDto,
  ): Promise<Task> {
    const task = await this.findOne(taskId, userId);

    const updatedTask = await this.taskModel
      .findByIdAndUpdate(taskId, updateTaskDto, { new: true })
      .exec();

    return updatedTask!;
  }

  async remove(
    taskId: string,
    userId: string,
  ): Promise<{ message: string; task: Task }> {
    await this.findOne(taskId, userId);

    // Soft delete using isActive flag
    const deletedTask = await this.taskModel
      .findByIdAndUpdate(taskId, { isActive: false }, { new: true })
      .exec();

    return {
      message: 'Task deleted successfully',
      task: deletedTask!,
    };
  }

  async toggleActive(taskId: string, userId: string): Promise<Task> {
    const task = await this.findOne(taskId, userId);

    const updatedTask = await this.taskModel
      .findByIdAndUpdate(taskId, { isActive: !task.isActive }, { new: true })
      .exec();

    return updatedTask!;
  }
}
