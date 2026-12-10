import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sql from './Postgres';
import { readFileSync } from 'node:fs';

@Injectable()
export class DatabaseConfig implements OnModuleInit, OnModuleDestroy {
  private pool: sql.ConnectionPool | null = null;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const host = this.configService.get<string>('DB_HOST', '127.0.0.1');
    const database = this.configService.get<string>('DB_NAME', 'quanlycaycanh');
    const port = Number(this.configService.get<string>('DB_PORT', '5432'));
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      throw new Error('DB_PORT không hợp lệ');

    this.pool = new sql.ConnectionPool({
      host,
      port,
      database,
      user: this.configService.get<string>('DB_USER', 'postgres'),
      password: this.configService.get<string>('DB_PASSWORD', ''),
      options: '-c timezone=Asia/Ho_Chi_Minh',
     ssl:
  this.configService.get<string>('DB_SSL', 'false') === 'true'
    ? {
        rejectUnauthorized: true,
        ...(process.env.DB_SSL_CA_PATH
          ? {
              ca: readFileSync(process.env.DB_SSL_CA_PATH, 'utf8'),
            }
          : {}),
      }
    : false,
    });

    await this.pool.connect();

    console.log(`Đã kết nối PostgreSQL: ${database}`);
  }

  getConnection(): sql.ConnectionPool {
    if (!this.pool?.connected) {
      throw new Error('PostgreSQL chưa được kết nối');
    }

    return this.pool;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.close();
    }
  }
}
