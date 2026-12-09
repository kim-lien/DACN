import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser, JwtGuard } from '../guards/JwtGuard';
import { AssetService } from '../services/AssetService';
import { CareService } from '../services/CareService';
import { DeliveryService } from '../services/DeliveryService';
import { DeliveryTrackingService } from '../services/DeliveryTrackingService';
import { ExtensionService } from '../services/ExtensionService';
import { GeoService } from '../services/GeoService';
import { NotificationService } from '../services/NotificationService';
import { OverviewService } from '../services/OverviewService';
import { DatabaseConfig } from '../config/DatabaseConfig';
type Request = { user: CurrentUser };
@Controller('operations')
@UseGuards(JwtGuard)
export class OperationsController {
  constructor(
    private readonly assets: AssetService,
    private readonly care: CareService,
    private readonly delivery: DeliveryService,
    private readonly extensions: ExtensionService,
    private readonly geo: GeoService,
    private readonly notifications: NotificationService,
    private readonly overview: OverviewService,
    private readonly tracking: DeliveryTrackingService,
  ) {}
  @Get('dashboard') dashboard(@Req() r: Request) {
    return this.overview.dashboard(r.user);
  }
  @Get('employees') employees(@Req() r: Request) {
    return this.overview.employees(r.user);
  }
  @Get('assets') listAssets(
    @Req() r: Request,
    @Query('q') q = '',
    @Query('state') state = '',
  ) {
    return this.assets.list(r.user, q, state);
  }
  @Post('assets/sync') syncAssets(@Req() r: Request) {
    return this.assets.sync(r.user);
  }
  @Get('assets/:id') asset(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.assets.detail(r.user, id);
  }
  @Patch('assets/:id/health') health(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: Parameters<AssetService['health']>[2],
  ) {
    return this.assets.health(r.user, id, b);
  }
  @Get('assets/:id/photos') assetPhotos(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.assets.photos(r.user, id);
  }
  @Post('assets/:id/photos') assetPhoto(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: Parameters<AssetService['addPhoto']>[2],
  ) {
    return this.assets.addPhoto(r.user, id, b);
  }
  @Get('tasks') tasks(@Req() r: Request) {
    return this.delivery.list(r.user);
  }
  @Post('tasks') createTask(
    @Req() r: Request,
    @Body() b: Parameters<DeliveryService['create']>[1],
  ) {
    return this.delivery.create(r.user, b);
  }
  @Get('tasks/:id') task(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.delivery.detail(r.user, id);
  }
  @Patch('tasks/:id') taskUpdate(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: Parameters<DeliveryService['update']>[2],
  ) {
    return this.delivery.update(r.user, id, b);
  }
  @Get('tasks/:id/tracking')
trackingDetail(
  @Req() r: Request,
  @Param('id', ParseIntPipe) id: number,
) {
  return this.tracking.get(r.user, id);
}

@Patch('tasks/:id/tracking')
trackingUpdate(
  @Req() r: Request,
  @Param('id', ParseIntPipe) id: number,
  @Body() body: {
    lat?: number;
    lng?: number;
    accuracy?: number;
    enabled?: boolean;
  },
) {
  return this.tracking.update(r.user, id, body);
}
  @Get('tasks/:id/photos') taskPhotos(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.delivery.photos(r.user, id);
  }
  @Post('tasks/:id/photos') taskPhoto(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: Parameters<DeliveryService['addPhoto']>[2],
  ) {
    return this.delivery.addPhoto(r.user, id, b);
  }
  @Get('care') careList(@Req() r: Request) {
    return this.care.list(r.user);
  }
  @Post('care') careCreate(
    @Req() r: Request,
    @Body() b: Parameters<CareService['create']>[1],
  ) {
    return this.care.create(r.user, b);
  }
  @Get('care/:id') careDetail(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.care.detail(r.user, id);
  }
  @Patch('care/:id') careUpdate(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: Parameters<CareService['update']>[2],
  ) {
    return this.care.update(r.user, id, b);
  }
  @Patch('care/:id/consent') careConsent(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: { agree: boolean },
  ) {
    return this.care.consent(r.user, id, b?.agree);
  }
  @Get('rentals') rentals(@Req() r: Request) {
    return this.overview.rentals(r.user);
  }
  @Get('rentals/:id') rental(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.overview.rentalDetail(r.user, id);
  }
  @Get('rentals/:id/addresses') rentalAddresses(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.overview.rentalAddresses(r.user, id);
  }
  @Patch('rentals/:id/location') rentalLocation(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: { maDiaChi: number },
  ) {
    return this.geo.rentalLocation(r.user, id, b);
  }
  @Post('rentals/:id/extension-quote') extensionQuote(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: { ngayKetThucMoi: string },
  ) {
    return this.extensions.quoteRequest(r.user, id, b?.ngayKetThucMoi);
  }
  @Post('rentals/:id/extensions') extensionCreate(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: Parameters<ExtensionService['create']>[2],
  ) {
    return this.extensions.create(r.user, id, b);
  }
  @Get('extensions') extensionList(@Req() r: Request) {
    return this.extensions.list(r.user);
  }
  @Patch('extensions/:id') extensionReview(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: Parameters<ExtensionService['review']>[2],
  ) {
    return this.extensions.review(r.user, id, b);
  }
  @Get('orders') orders(@Req() r: Request) {
    return this.overview.orders(r.user);
  }
  @Get('orders/:id') order(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.overview.orderDetail(r.user, id);
  }
  @Patch('orders/:id/assign') assignOrder(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: { maNV: number },
  ) {
    return this.overview.assignOrder(r.user, id, b?.maNV);
  }
  @Get('gis') gis(@Req() r: Request, @Query() q: Record<string, string>) {
    return this.geo.points(r.user, q);
  }
  @Get('geocode') geocode(@Query('q') q: string) {
    return this.geo.search(q);
  }
  @Patch('locations/:kind/:id') coordinates(
    @Req() r: Request,
    @Param('kind') kind: string,
    @Param('id', ParseIntPipe) id: number,
    @Body() b: { kinhDo: number; viDo: number },
  ) {
    return this.geo.coordinates(r.user, kind, id, b);
  }
  @Get('notifications') notificationsList(@Req() r: Request) {
    return this.notifications.list(r.user);
  }
  @Patch('notifications/read-all') notificationsAll(@Req() r: Request) {
    return this.notifications.read(r.user, 'all');
  }
  @Patch('notifications/:id') notificationRead(
    @Req() r: Request,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.notifications.read(r.user, id);
  }
  @Get('reports') reports(
    @Req() r: Request,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.overview.report(r.user, from, to);
  }
  @Get('reports/export') async reportExport(
    @Req() r: Request,
    @Res() res: Response,
    @Query('kind') kind = 'monthly',
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="nhai-report.csv"',
    );
    res.send(await this.overview.csv(r.user, kind, from, to));
  }
}
@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly geo: GeoService,
    private readonly db: DatabaseConfig,
  ) {}
  @Get('stores') stores() {
    return this.geo.stores();
  }
  @Get('promotions') async promotions() {
    return (
      await this.db
        .getConnection()
        .native.query(
          `SELECT k."MaKM",k."TenKM",k."MaApDung",k."MoTa",k."NgayBatDau",k."NgayKetThuc",k."SoLuotToiDa",k."SoLuotDaDung",COALESCE((SELECT jsonb_agg(jsonb_build_object('MaCTKM',c."MaCTKM",'DoiTuong',c."DoiTuong",'MaSP',c."MaSP",'MaChinhSach',c."MaChinhSach",'PhanTramGiam',c."PhanTramGiam",'GiaKhuyenMai',c."GiaKhuyenMai",'SoLuongGioiHan',c."SoLuongGioiHan",'SoLuongDaDung',c."SoLuongDaDung")) FROM public."ChiTietKhuyenMai" c WHERE c."MaKM"=k."MaKM"),'[]'::jsonb) AS rules FROM public."KhuyenMai" k WHERE k."TrangThai"=1 AND k."NgayBatDau"<=LOCALTIMESTAMP(0) AND k."NgayKetThuc">=LOCALTIMESTAMP(0) AND (k."SoLuotToiDa" IS NULL OR k."SoLuotDaDung"<k."SoLuotToiDa") ORDER BY k."MaKM" DESC LIMIT 50`,
        )
    ).rows;
  }
}
