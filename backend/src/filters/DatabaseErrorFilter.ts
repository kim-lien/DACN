import {
  ArgumentsHost,
  Catch,
  HttpException,
  Logger,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
@Catch()
export class DatabaseErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(DatabaseErrorFilter.name);
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      response.status(error.getStatus()).json(error.getResponse());
      return;
    }
    const code = (error as { code?: string })?.code;
    if (code === '23505') {
      response
        .status(409)
        .json({
          message:
            'Dữ liệu đã tồn tại hoặc công việc này đã được phân công. Vui lòng tải lại và kiểm tra.',
        });
      return;
    }
    const invalidData: Record<string, string> = {
      '23503': 'Dữ liệu liên quan không tồn tại hoặc đang được sử dụng.',
      '23514': 'Dữ liệu không đáp ứng quy tắc nghiệp vụ.',
      '23502': 'Thiếu thông tin bắt buộc.',
      '22P02': 'Giá trị nhập không hợp lệ.',
      '22007': 'Ngày giờ nhập không hợp lệ.',
      '22008': 'Ngày giờ nằm ngoài khoảng cho phép.',
      '22003': 'Giá trị số nằm ngoài khoảng cho phép.',
    };
    if (code && invalidData[code]) {
      response.status(400).json({ message: invalidData[code] });
      return;
    }
    if (code === '40001' || code === '40P01') {
      response.status(409).json({
        message:
          'Dữ liệu vừa thay đổi trong một giao dịch khác. Vui lòng tải lại và thử lại.',
      });
      return;
    }
    if (code === 'P0001') {
      response.status(400).json({ message: (error as Error).message });
      return;
    }
    this.logger.error(error);
    response
      .status(500)
      .json({ message: 'Không thể xử lý yêu cầu. Vui lòng thử lại sau.' });
  }
}
