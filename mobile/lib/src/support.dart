import 'package:flutter/material.dart';
import 'api.dart';
import 'ui.dart';
import 'collection.dart';
import 'photos.dart';
import 'commerce.dart';

const ended = ['Đã đóng', 'Từ chối', 'Đã hủy'];
Widget tickets(
  RestApi api, {
  String? group,
  bool sla = false,
}) => CollectionPage(
  title: sla ? 'Theo dõi SLA' : group ?? 'Yêu cầu hỗ trợ',
  load: () async {
    final r = await api.get(
      sla
          ? '/support/sla'
          : '/support/tickets${group == null ? '' : '?group=${Uri.encodeComponent(group)}'}',
    );
    return r;
  },
  onCreate: api.customer ? (c) => createTicket(c, api) : null,
  onTap: (c, r) => open(c, ticketDetail(api, r['MaYC'])),
);
Future<void> createTicket(BuildContext c, RestApi api) async {
  final orders = rows(await api.get('/support/orders'));
  if (!c.mounted) return;
  final first = await form(c, 'Chọn cây cần hỗ trợ', [
    Field(
      'index',
      'Sản phẩm trong đơn',
      type: 'select',
      options: orders
          .asMap()
          .entries
          .map(
            (e) => Choice(
              e.key,
              '${e.value['LoaiDon']} #${e.value['MaDon']} · ${e.value['TenSP']}',
            ),
          )
          .toList(),
    ),
    select('nhomYeuCau', 'Nhóm yêu cầu', ['Hậu mãi', 'Bảo hành', 'Đổi trả']),
  ]);
  if (first == null) return;
  final o = orders[first['index'] as int];
  final params = Uri(
    queryParameters: {
      'loaiDon': '${o['LoaiDon']}',
      'maDon': '${o['MaDon']}',
      'maChiTiet': '${o['MaChiTiet']}',
      'nhomYeuCau': '${first['nhomYeuCau']}',
    },
  ).query;
  final all = await Future.wait([
    api.get('/support/policies?$params'),
    api.get('/support/channels'),
  ]);
  final policies = rows(all[0]);
  if (!c.mounted) return;
  if (policies.isEmpty) {
    notify(c, 'Sản phẩm chưa có dịch vụ phù hợp hoặc đã hết thời hạn hỗ trợ.');
    return;
  }
  final v = await form(c, 'Gửi yêu cầu hỗ trợ', [
    Field(
      'maChinhSach',
      'Dịch vụ áp dụng',
      type: 'select',
      options: choices(policies, 'MaChinhSach', 'TenDichVu'),
    ),
    Field(
      'maKenh',
      'Kênh tiếp nhận',
      type: 'select',
      options: choices(rows(all[1]), 'MaKenh', 'TenKenh'),
    ),
    const Field('tieuDe', 'Tiêu đề'),
    const Field('moTa', 'Mô tả tình trạng', type: 'textarea'),
    select('mucDo', 'Mức độ', [
      'Thấp',
      'Trung bình',
      'Cao',
      'Khẩn cấp',
    ], initial: 'Trung bình'),
  ], submit: 'Gửi yêu cầu');
  if (v == null || !c.mounted) return;
  final body = {
    ...v,
    'nhomYeuCau': first['nhomYeuCau'],
    'loaiYeuCau': first['nhomYeuCau'],
    if (o['LoaiDon'] == 'Mua') ...{
      'maDH': o['MaDon'],
      'maCTDH': o['MaChiTiet'],
    },
    if (o['LoaiDon'] == 'Thuê') ...{
      'maDT': o['MaDon'],
      'maCTDT': o['MaChiTiet'],
    },
  };
  final result = record(await api.post('/support/tickets', body));
  if (c.mounted) {
    notify(c, 'Đã tạo yêu cầu #${result['maYC']}');
    await open(c, ticketDetail(api, result['maYC']));
  }
}

Widget ticketDetail(RestApi api, dynamic id) => RemotePage(
  title: 'Yêu cầu #$id',
  load: () => api.get('/support/tickets/$id'),
  builder: (c, data, reload) {
    final r = record(data), t = record(r['ticket']);
    final closed = ended.contains(t['TrangThai']);
    return [
      ...document(r),
      ActionButton(
        'Xem và bổ sung ảnh',
        () => open(
          c,
          PhotosPage(
            api: api,
            endpoint: '/support/tickets/$id/images',
            editable: !closed,
          ),
        ),
      ),
      ActionButton(
        'Lịch hẹn liên quan',
        () => open(c, appointments(api, ticketId: id)),
      ),
      if (!closed)
        ActionButton(
          'Trao đổi với ${api.customer ? 'cửa hàng' : 'khách hàng'}',
          () async {
            final channels = rows(await api.get('/support/channels'));
            if (!c.mounted) return;
            final v = await form(c, 'Gửi nội dung trao đổi', [
              Field(
                'maKenh',
                'Kênh',
                type: 'select',
                options: choices(channels, 'MaKenh', 'TenKenh'),
                initial: t['MaKenhTiepNhan'],
              ),
              const Field('noiDung', 'Nội dung', type: 'textarea'),
            ], submit: 'Gửi');
            if (v != null &&
                c.mounted &&
                await execute(
                  c,
                  () => api.post('/support/tickets/$id/messages', v),
                )) {
              reload();
            }
          },
        ),
      if (api.admin && !closed)
        ActionButton('Phân công nhân viên xử lý', () async {
          final opts = await employees(api);
          if (!c.mounted) return;
          final v = await form(c, 'Phân công xử lý', [
            Field(
              'maNV',
              'Nhân viên',
              type: 'select',
              options: opts,
              initial: t['MaNVXuLy'],
            ),
          ]);
          if (v != null &&
              c.mounted &&
              await execute(
                c,
                () => api.patch('/support/tickets/$id/assign', v),
              )) {
            reload();
          }
        }),
      if (!api.customer && !closed)
        ActionButton('Cập nhật trạng thái và xác minh', () async {
          final v = await form(c, 'Cập nhật yêu cầu', [
            select('trangThai', 'Trạng thái', [
              'Đã tiếp nhận',
              'Đang xác minh',
              'Đang xử lý',
              'Chờ khách hàng',
              'Đã xử lý',
            ]),
            const Field('lyDo', 'Kết quả xác minh / lý do', type: 'textarea'),
          ]);
          if (v != null &&
              c.mounted &&
              await execute(
                c,
                () => api.patch('/support/tickets/$id/status', v),
              )) {
            reload();
          }
        }),
      if (!api.customer && !closed && t['NhomYeuCau'] == 'Hậu mãi')
        ActionButton('Hoàn tất hậu mãi', () async {
          final v = await form(c, 'Kết quả hậu mãi', [
            const Field('ketQua', 'Kết quả thực hiện', type: 'textarea'),
          ]);
          if (v != null &&
              c.mounted &&
              await confirm(
                c,
                'Đóng yêu cầu sau khi các lịch hẹn đã hoàn tất?',
              ) &&
              c.mounted &&
              await execute(
                c,
                () => api.patch('/support/tickets/$id/aftersales/complete', v),
              )) {
            reload();
          }
        }),
      if (t['NhomYeuCau'] == 'Bảo hành')
        ...warrantyActions(c, api, id, t, reload, closed),
    ];
  },
);
List<Widget> warrantyActions(
  BuildContext c,
  RestApi api,
  dynamic id,
  JsonMap t,
  VoidCallback reload,
  bool closed,
) {
  if (api.customer || closed) return [];
  final endpoint = '/support/tickets/$id/warranty';
  if (t['MaBH'] == null) {
    return [
      ActionButton(
        'Lập phiếu bảo hành',
        () async {
          if (await execute(c, () => api.post(endpoint))) reload();
        },
        question: 'Lập phiếu bảo hành theo quyền lợi hiện tại?',
      ),
    ];
  }
  final fields = [
    const Field('nguyenNhan', 'Nguyên nhân hư hỏng', type: 'textarea'),
    const Field('ketQuaKiemTra', 'Kết quả kiểm tra', type: 'textarea'),
    select('huongXuLy', 'Hướng xử lý', [
      'Sửa chữa',
      'Chăm sóc',
      'Thay cây',
      'Hoàn tiền',
    ]),
  ];
  final initial = {
    'nguyenNhan': t['NguyenNhan'],
    'ketQuaKiemTra': t['KetQuaKiemTra'],
    'huongXuLy': t['HuongXuLy'],
  };
  return [
    ActionButton('Lưu kiểm tra bảo hành', () async {
      final v = await form(c, 'Kiểm tra bảo hành', fields, initial: initial);
      if (v != null &&
          c.mounted &&
          await execute(c, () => api.patch('$endpoint/inspect', v))) {
        reload();
      }
    }),
    if (t['TrangThaiBaoHanh'] == 'Chờ xác minh')
      ActionButton('Xác minh đủ điều kiện', () async {
        final v = await form(c, 'Xác minh bảo hành', [
          const Field('ketQua', 'Kết luận kiểm tra', type: 'textarea'),
        ]);
        if (v != null &&
            c.mounted &&
            await execute(
              c,
              () => api.patch(endpoint, {...v, 'ketLuan': 'Đủ điều kiện'}),
            )) {
          reload();
        }
      }),
    if (['Đủ điều kiện', 'Đang xử lý'].contains(t['TrangThaiBaoHanh']))
      ActionButton('Xử lý / hoàn tất bảo hành', () async {
        final v = await form(c, 'Cập nhật bảo hành', [
          ...fields,
          select('trangThai', 'Trạng thái', ['Đang xử lý', 'Hoàn tất']),
        ], initial: initial);
        if (v != null &&
            c.mounted &&
            await confirm(
              c,
              'Lưu kết quả bảo hành? Chọn Hoàn tất sẽ đóng yêu cầu.',
            ) &&
            c.mounted &&
            await execute(c, () => api.patch('$endpoint/process', v))) {
          reload();
        }
      }),
    ActionButton('Từ chối bảo hành', () async {
      final v = await form(c, 'Lý do từ chối', [
        const Field('ketQua', 'Lý do', type: 'textarea'),
      ]);
      if (v != null &&
          c.mounted &&
          await execute(
            c,
            () => api.patch(endpoint, {...v, 'ketLuan': 'Từ chối'}),
          )) {
        reload();
      }
    }),
  ];
}

Widget appointments(RestApi api, {dynamic ticketId}) => CollectionPage(
  title: ticketId == null ? 'Lịch hẹn hậu mãi' : 'Lịch hẹn yêu cầu #$ticketId',
  load: () => api.get(
    ticketId == null
        ? '/support/appointments'
        : '/support/tickets/$ticketId/appointments',
  ),
  onCreate: api.admin ? (c) => createAppointment(c, api, ticketId) : null,
  onTap: (c, row) => open(c, appointmentDetail(api, row['MaLich'])),
);
Future<void> createAppointment(
  BuildContext c,
  RestApi api,
  dynamic ticketId,
) async {
  final tickets = rows(await api.get('/support/tickets'))
      .where(
        (r) =>
            ['Bảo hành', 'Hậu mãi'].contains(r['NhomYeuCau']) &&
            !ended.contains(r['TrangThai']),
      )
      .toList();
  final opts = await employees(api);
  if (!c.mounted) return;
  final choice = await form(c, 'Chọn yêu cầu', [
    Field(
      'maYC',
      'Yêu cầu',
      type: 'select',
      options: choices(tickets, 'MaYC', 'TieuDe'),
      initial: ticketId,
    ),
  ]);
  if (choice == null) return;
  final t = tickets.firstWhere((t) => t['MaYC'] == choice['maYC']);
  if (!c.mounted) return;
  final v = await form(c, 'Tạo lịch hẹn', [
    Field('maNV', 'Nhân viên', type: 'select', options: opts),
    select(
      'loaiCongViec',
      'Công việc',
      t['NhomYeuCau'] == 'Bảo hành'
          ? ['Kiểm tra', 'Sửa chữa', 'Thay cây', 'Chăm sóc']
          : [
              'Tư vấn',
              'Chăm sóc',
              'Kiểm tra',
              'Bón phân',
              'Tưới nước',
              'Cắt tỉa',
              'Trồng cây',
              'Thay đất',
            ],
    ),
    const Field('ngayHen', 'Ngày giờ hẹn', type: 'datetime'),
    const Field('diaDiem', 'Địa điểm'),
  ]);
  if (v != null && c.mounted) {
    await execute(
      c,
      () => api.post('/support/tickets/${choice['maYC']}/appointments', v),
    );
  }
}

Widget appointmentDetail(RestApi api, dynamic id) => RemotePage(
  title: 'Lịch hẹn #$id',
  load: () async => rows(await api.get('/support/appointments')).firstWhere(
    (r) => r['MaLich'] == id,
    orElse: () => throw Exception('Không tìm thấy lịch hẹn.'),
  ),
  builder: (c, data, reload) {
    final r = record(data);
    final next = {
      'Chờ xác nhận': 'Đã xác nhận',
      'Đã xác nhận': 'Đang thực hiện',
      'Đang thực hiện': 'Hoàn tất',
    }[r['TrangThai']];
    return [
      section('Thông tin lịch hẹn', [facts(r)]),
      ActionButton(
        'Yêu cầu liên quan',
        () => open(c, ticketDetail(api, r['MaYC'])),
      ),
      if (!api.customer && next != null)
        ...[next, 'Đã hủy'].map(
          (s) => ActionButton(s, () async {
            final v = await form(c, s, [
              Field(
                'ketQua',
                s == 'Đã hủy' ? 'Lý do hủy' : 'Kết quả thực hiện',
                type: 'textarea',
                required: s == 'Hoàn tất' || s == 'Đã hủy',
              ),
            ]);
            if (v != null &&
                c.mounted &&
                await execute(
                  c,
                  () => api.patch('/support/appointments/$id', {
                    ...v,
                    'trangThai': s,
                  }),
                )) {
              reload();
            }
          }, question: 'Chuyển lịch sang $s?'),
        ),
    ];
  },
);
