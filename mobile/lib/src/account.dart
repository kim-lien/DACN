import 'package:flutter/material.dart';
import 'api.dart';
import 'ui.dart';
import 'collection.dart';
import 'geo.dart';
import 'package:latlong2/latlong.dart';

List<Field> addressFields = [
  const Field('tenNguoiNhan', 'Tên người nhận'),
  const Field('soDienThoai', 'Số điện thoại'),
  const Field('tinhThanh', 'Tỉnh/thành phố'),
  const Field('quanHuyen', 'Quận/huyện', required: false),
  const Field('phuongXa', 'Phường/xã', required: false),
  const Field('diaChiChiTiet', 'Địa chỉ chi tiết'),
  const Field(
    'kinhDo',
    'Kinh độ',
    type: 'number',
    required: false,
    min: -180,
    max: 180,
  ),
  const Field(
    'viDo',
    'Vĩ độ',
    type: 'number',
    required: false,
    min: -90,
    max: 90,
  ),
  const Field('macDinh', 'Địa chỉ mặc định', type: 'checkbox', required: false),
];
JsonMap addressInput(JsonMap r) => {
  'tenNguoiNhan': r['TenNguoiNhan'],
  'soDienThoai': r['SDT'],
  'tinhThanh': r['TinhThanh'],
  'quanHuyen': r['QuanHuyen'],
  'phuongXa': r['PhuongXa'],
  'diaChiChiTiet': r['DiaChiChiTiet'],
  'kinhDo': r['KinhDo'],
  'viDo': r['ViDo'],
  'macDinh': truth(r['MacDinh']),
};
Widget addresses(RestApi api) => CollectionPage(
  title: 'Sổ địa chỉ',
  load: () => api.get('/addresses'),
  onCreate: (c) async {
    final v = await form(c, 'Thêm địa chỉ', addressFields);
    if (v != null && c.mounted) {
      await execute(c, () => api.post('/addresses', v));
    }
  },
  onTap: (c, r) async {
    await open(
      c,
      RemotePage(
        title: 'Địa chỉ giao nhận',
        load: () => Future.value(r),
        builder: (c, data, reload) => [
          section('Địa chỉ', [facts(record(data))]),
          if (number(r['ViDo']) != 0 && number(r['KinhDo']) != 0)
            section('Vị trí trên bản đồ', [
              MobileLocationPicker(
                api: api,
                value: LatLng(
                  number(r['ViDo']).toDouble(),
                  number(r['KinhDo']).toDouble(),
                ),
                onChanged: (point) async {
                  await api.put('/addresses/${r['MaDiaChi']}', {
                    ...addressInput(r),
                    'viDo': point.latitude,
                    'kinhDo': point.longitude,
                  });
                },
              ),
            ]),
          ActionButton('Chỉnh sửa địa chỉ', () async {
            final v = await form(
              c,
              'Sửa địa chỉ',
              addressFields,
              initial: addressInput(r),
            );
            if (v != null &&
                c.mounted &&
                await execute(
                  c,
                  () => api.put('/addresses/${r['MaDiaChi']}', v),
                ) &&
                c.mounted) {
              Navigator.pop(c);
            }
          }),
          ActionButton('Xóa địa chỉ', () async {
            if (await execute(
                  c,
                  () => api.delete('/addresses/${r['MaDiaChi']}'),
                ) &&
                c.mounted) {
              Navigator.pop(c);
            }
          }, question: 'Xóa địa chỉ này khỏi sổ địa chỉ?'),
        ],
      ),
    );
  },
);
Widget account(RestApi api, Future<void> Function() logout) => RemotePage(
  title: 'Tài khoản của tôi',
  load: () => api.get('/account'),
  builder: (c, data, reload) => [
    section('Hồ sơ cá nhân', [facts(record(data))]),
    ActionButton('Chỉnh sửa hồ sơ', () async {
      final r = record(data);
      final v = await form(
        c,
        'Chỉnh sửa hồ sơ',
        [
          const Field('hoTen', 'Họ tên'),
          const Field('email', 'Email', type: 'email'),
          const Field('sdt', 'Điện thoại', required: false),
          const Field('ngaySinh', 'Ngày sinh', type: 'date', required: false),
          select('gioiTinh', 'Giới tính', [
            'Nam',
            'Nữ',
            'Khác',
          ], required: false),
        ],
        initial: {
          'hoTen': r['HoTen'],
          'email': r['Email'],
          'sdt': r['SDT'],
          'ngaySinh': r['NgaySinh'],
          'gioiTinh': r['GioiTinh'],
        },
      );
      if (v != null &&
          c.mounted &&
          await execute(c, () => api.patch('/account', v))) {
        reload();
      }
    }),
    ActionButton('Đổi mật khẩu', () async {
      final v = await form(c, 'Đổi mật khẩu', [
        const Field('matKhauCu', 'Mật khẩu hiện tại', type: 'password'),
        const Field('matKhauMoi', 'Mật khẩu mới', type: 'password'),
        const Field('confirm', 'Xác nhận mật khẩu mới', type: 'password'),
      ]);
      if (v == null || !c.mounted) return;
      if (v['matKhauMoi'] != v['confirm']) {
        notify(c, 'Mật khẩu xác nhận không khớp.');
        return;
      }
      v.remove('confirm');
      if (await execute(
        c,
        () => api.patch('/account/password', v),
        message: 'Đã đổi mật khẩu. Vui lòng đăng nhập lại.',
      )) {
        await logout();
      }
    }),
    if (api.customer) ActionButton('Sổ địa chỉ', () => open(c, addresses(api))),
    ActionButton('Đăng xuất', logout, question: 'Đăng xuất khỏi thiết bị này?'),
  ],
);
