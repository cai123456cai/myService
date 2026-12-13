import { Body, Controller, Get, Post, Param, Delete, Put, Query } from '@nestjs/common';
import { UserService } from './user.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { QueryUserDto } from './dto/query-user.dto.js';



@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) { }

  @Get('name')
  getName(): string {
    return this.userService.getName();
  }

  @Get('list')
  findAll() {
    return this.userService.findAll();
  }

  @Get('page')
  getUserPage(@Query() query: QueryUserDto) {
    return this.userService.getUserPage(query);
  }

  @Post('add')
  addUser(@Body() user: CreateUserDto) {
    return this.userService.addUser(user);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.userService.findOne(id);
  }

  @Delete(':id')
  removeUser(@Param('id') id: string) {
    return this.userService.removeUser(id);
  }

  @Put('update/:id')
  updateUser(@Param('id') id: string, @Body() user: UpdateUserDto) {
    return this.userService.updateUser(id, user);
  }
}
