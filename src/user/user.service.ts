import { Injectable } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { QueryUserDto } from './dto/query-user.dto.js';


@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) { }
  getName(): string {
    return '我是蔡一句!';
  }

  // 获取所有用户
  async findAll() {
    const users = await this.prisma.user.findMany(
      {
        // 选择需要返回的字段
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: {
          createdAt: 'desc', // 按创建时间降序排列
        },
      }
    );

    return { total: users.length, data: users };
  }

  // 获取单个用户
  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: parseInt(id) },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        // 关联查询用户的文章
        posts: {
          select: {
            id: true,
            title: true,
            content: true,
            createdAt: true,
            updatedAt: true,
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });
    if (!user) {
      return { success: false, message: `用户ID为${id}的用户不存在!` };
    }
    return { success: true, data: user };
  }

  // 删除用户
  async removeUser(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: parseInt(id) },
    });
    if (!user) {
      return { success: false, message: `用户ID为${id}的用户不存在!` };
    }
    await this.prisma.user.delete({
      where: { id: parseInt(id) },
    });
    return { success: true, message: `用户ID为${id}的用户已删除!` };
  }

  async addUser(createUserDto: CreateUserDto) {
    const user = await this.prisma.user.create({
      data: {
        name: createUserDto.name,
        email: createUserDto.email,
        password: createUserDto.password,
        role: createUserDto.role || 'user',
      }
    });
    return {
      success: true,
      message: `用户${createUserDto.name}添加成功!`,
      data: user
    };
  }

  // 更新用户
  async updateUser(id: string, updateUserDto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: parseInt(id) },
    });
    if (!user) {
      return { success: false, message: `用户ID为${id}的用户不存在!` };
    }
    const updatedUser = await this.prisma.user.update({
      where: { id: parseInt(id) },
      data: {
        name: updateUserDto.name,
        email: updateUserDto.email,
        password: updateUserDto.password,
        role: updateUserDto.role,
      },
    });
    return { success: true, message: `用户ID为${id}的用户已更新!`, data: updatedUser };
  }

  // 分页查询用户
  // getUserPage(query: QueryUserDto) {
  //   const { page = '1', pageSize = '10', name, role } = query;

  //   // 计算跳过的记录数和每页的记录数
  //   // 第一页：skip = (1-1)*10 = 0, 从第一条开始取
  //   // 第二页：skip = (2-1)*10 = 10, 从第11条开始取
  //   // 第三页：skip = (3-1)*10 = 20, 从第21条开始取
  //   const skip = (parseInt(page) - 1) * parseInt(pageSize);
  //   // take 表示每页取多少条记录
  //   const take = parseInt(pageSize);

  //   return this.prismaService.user.findMany({
  //     where: {
  //       name: name ? { contains: name } : undefined,
  //       role: role ? { equals: role } : undefined,
  //     },
  //     skip,
  //     take,
  //     orderBy: {
  //       createdAt: 'desc',
  //     },
  //   }).then(users => {
  //     return { total: users.length, data: users };
  //   });
  // }

  // 分页查询用户(返回总页数)
  async getUserPage(query: QueryUserDto) {
    const { page = '1', pageSize = '10', name, role } = query;

    // 计算跳过的记录数和每页的记录数
    // 第一页：skip = (1-1)*10 = 0, 从第一条开始取
    // 第二页：skip = (2-1)*10 = 10, 从第11条开始取
    // 第三页：skip = (3-1)*10 = 20, 从第21条开始取
    const skip = (parseInt(page) - 1) * parseInt(pageSize);
    // take 表示每页取多少条记录
    const take = parseInt(pageSize);

    const where: any = {}
    if (name) {
      where['name'] = { contains: name, mode: 'insensitive' }; // 模糊查询，忽略大小写
    }
    if (role) {
      where['role'] = { equals: role };
    }

    /*
    $transaction: 事务
    1. 事务中执行的操作会在同一个数据库连接中执行，保证了数据的一致性。
    2. 如果事务中的任意一个操作失败，整个事务会回滚，所有的操作都会被撤销。
    3. 可以在事务中执行多个查询和写入操作，确保它们要么全部成功，要么全部失败。
    4. 可以提高性能，因为事务可以减少数据库连接的开销。
    5. 可以确保数据的完整性，避免出现部分更新的情况。 
     */
    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }), // 计算总数
      this.prisma.user.findMany({
        where,
        skip,
        take,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
    ]);
    // 计算总页数
    const totalPage = Math.ceil(total / take);

    return {
      pagination: {
        total,  // 总记录数
        totalPage,  // 总页数
        currentPage: parseInt(page), // 当前页
        pageSize: take, // 每页记录数
        hasNextPage: parseInt(page) < totalPage, // 是否有下一页
        hasPrevPage: parseInt(page) > 1, // 是否有上一页
      },
      data: users,
    };

  }
}