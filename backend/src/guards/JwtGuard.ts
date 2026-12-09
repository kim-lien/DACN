import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DatabaseConfig } from '../config/DatabaseConfig';

export interface CurrentUser {
  sub: number;
  role: string;
  maKH: number | null;
  maNV: number | null;
  version?: number;
}

@Injectable()
export class JwtGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly db: DatabaseConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authorization = request.headers.authorization ?? '';
    const token = authorization.startsWith('Bearer ')
      ? authorization.slice(7)
      : '';

    if (!token) {
      throw new UnauthorizedException('Bạn chưa đăng nhập');
    }

    try {
      request.user = await this.jwt.verifyAsync<CurrentUser>(token);
      const account = (
        await this.db
          .getConnection()
          .native.query(
            `SELECT nd."TrangThai",nd."PhienBanToken",vt."TenVaiTro" FROM public."NguoiDung" nd JOIN public."VaiTro" vt ON vt."MaVaiTro"=nd."MaVaiTro" WHERE nd."MaNguoiDung"=$1`,
            [request.user.sub],
          )
      ).rows[0];
      if (
        !account?.TrangThai ||
        account.TenVaiTro !== request.user.role ||
        Number(request.user.version ?? 0) !== account.PhienBanToken
      )
        throw new UnauthorizedException();
      return true;
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }
  }
}
