import 'package:flutter/material.dart';
import 'dart:convert';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';
import 'api.dart';
import 'ui.dart';
import 'collection.dart';
import 'photos.dart';
import 'commerce.dart';
import 'map_tiles.dart';

Future<void> directions(BuildContext context, JsonMap r) async {
  if (r['ViDo'] == null || r['KinhDo'] == null) {
    throw const FormatException('Chưa có tọa độ địa điểm.');
  }
  bool enabled = await Geolocator.isLocationServiceEnabled();
  if (!enabled) {
    throw const FormatException('Hãy bật dịch vụ định vị trên thiết bị.');
  }
  var permission = await Geolocator.checkPermission();
  if (permission == LocationPermission.denied) {
    permission = await Geolocator.requestPermission();
  }
  if (permission == LocationPermission.denied ||
      permission == LocationPermission.deniedForever) {
    throw const FormatException('Ứng dụng cần quyền vị trí để chỉ đường.');
  }
  final position = await Geolocator.getCurrentPosition(
    locationSettings: const LocationSettings(
      accuracy: LocationAccuracy.high,
      timeLimit: Duration(seconds: 15),
    ),
  );
  final destination = LatLng(
    number(r['ViDo']).toDouble(),
    number(r['KinhDo']).toDouble(),
  );
  final origin = LatLng(position.latitude, position.longitude);
  final uri = Uri.parse(
    'https://router.project-osrm.org/route/v1/driving/'
    '${origin.longitude},${origin.latitude};'
    '${destination.longitude},${destination.latitude}'
    '?overview=full&geometries=geojson',
  );
  final response = await http.get(uri).timeout(const Duration(seconds: 15));
  if (response.statusCode != 200) {
    throw const FormatException('Dịch vụ chỉ đường không phản hồi.');
  }
  final data = jsonDecode(response.body) as Map<String, dynamic>;
  final routes = data['routes'] as List?;
  if (data['code'] != 'Ok' || routes == null || routes.isEmpty) {
    throw const FormatException('Không tìm thấy tuyến đường phù hợp.');
  }
  final route = record(routes.first);
  final distance = number(route['distance']).toDouble();
  final duration = number(route['duration']).toDouble();
  final geometry = record(route['geometry']);
  final coordinates = (geometry['coordinates'] as List?) ?? const [];
  final polyline = coordinates
      .whereType<List>()
      .where((p) => p.length >= 2)
      .map((p) => LatLng(number(p[1]).toDouble(), number(p[0]).toDouble()))
      .toList();
  if (!context.mounted) return;
  await showDialog<void>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      title: const Text('Chỉ đường trong hệ thống'),
      content: SizedBox(
        width: double.maxFinite,
        height: 420,
        child: Column(
          children: [
            Text(
              'Khoảng cách ${(distance / 1000).toStringAsFixed(2)} km · '
              '${(duration / 60).ceil()} phút dự kiến',
            ),
            const SizedBox(height: 8),
            Expanded(
              child: FlutterMap(
  options: MapOptions(
    initialCenter: destination,
    initialZoom: 14,
  ),
  children: [
    mobileMapTileLayer(),
    PolylineLayer(
      polylines: [
        if (polyline.length >= 2)
          Polyline(
            points: polyline,
            strokeWidth: 5,
            color: const Color(0xff1976d2),
          ),
      ],
    ),
    MarkerLayer(
      markers: [
        Marker(
          point: origin,
          width: 36,
          height: 36,
          child: const Icon(
            Icons.my_location,
            color: Color(0xff1976d2),
            size: 32,
          ),
        ),
        Marker(
          point: destination,
          width: 44,
          height: 44,
          child: const Icon(
            Icons.location_on,
            color: Color(0xff315b3d),
            size: 42,
          ),
        ),
      ],
    ),
    mobileMapAttribution(),
  ],
),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(dialogContext),
          child: const Text('Đóng'),
        ),
      ],
    ),
  );
}

class ScheduleList extends StatefulWidget {
  const ScheduleList({
    super.key,
    required this.api,
    required this.kind,
    this.history = false,
  });
  final RestApi api;
  final String kind;
  final bool history;
  @override
  State<ScheduleList> createState() => _ScheduleListState();
}

class _ScheduleListState extends State<ScheduleList> {
  String? selectedDay;
  @override
  Widget build(BuildContext c) {
    final api = widget.api, isTask = widget.kind == 'tasks';
    return CollectionPage(
      key: ValueKey('${widget.kind}-$selectedDay'),
      title: isTask
          ? (widget.history ? 'Lịch sử giao nhận' : 'Giao cây và thu hồi')
          : 'Lịch chăm sóc từng cây',
      load: () async => rows(await api.get('/operations/${widget.kind}'))
          .where(
            (r) =>
                (selectedDay == null ||
                    '${r['NgayHen']}'.startsWith(selectedDay!)) &&
                (!widget.history ||
                    [
                      'Hoàn tất',
                      'Thất bại',
                      'Đã hủy',
                    ].contains(r['TrangThai'])),
          )
          .toList(),
      onCreate: api.admin
          ? (c) => isTask ? createTask(c, api) : createCare(c, api)
          : null,
      onTap: (c, r) => open(
        c,
        isTask
            ? taskDetail(api, r['MaCongViec'])
            : careDetail(api, r['MaLichCS']),
      ),
      actions: (c, _, reload) => [
        ActionButton(
          selectedDay == null
              ? 'Lọc theo ngày'
              : 'Ngày ${date(selectedDay)} · đổi ngày',
          () async {
            final d = await showDatePicker(
              context: c,
              firstDate: DateTime(2020),
              lastDate: DateTime(2100),
              initialDate: DateTime.now(),
            );
            if (d != null && mounted) setState(() => selectedDay = day(d));
          },
        ),
        if (selectedDay != null)
          TextButton(
            onPressed: () => setState(() => selectedDay = null),
            child: const Text('Xem tất cả ngày'),
          ),
      ],
    );
  }
}

Future<void> createTask(BuildContext c, RestApi api) async {
  final first = await form(c, 'Loại nhiệm vụ', [
    select('loaiCongViec', 'Công việc', [
      'Giao hàng mua',
      'Giao cây thuê',
      'Thu hồi cây',
    ]),
  ]);
  if (first == null) return;
  final kind = first['loaiCongViec'];
  final orders =
      rows(
            await api.get(
              kind == 'Giao hàng mua'
                  ? '/operations/orders'
                  : '/operations/rentals',
            ),
          )
          .where(
            (r) =>
                (kind == 'Giao hàng mua'
                        ? ['Đang chuẩn bị', 'Đang giao']
                        : kind == 'Giao cây thuê'
                        ? ['Đã xác nhận']
                        : ['Đang thuê', 'Chờ trả cây'])
                    .contains(r['TrangThai']),
          )
          .toList();
  final workers = await employees(api, delivery: true);
  if (!c.mounted) return;
  final v = await form(c, 'Phân công giao nhận', [
    Field(
      'index',
      'Đơn đã sẵn sàng',
      type: 'select',
      options: orders
          .asMap()
          .entries
          .map(
            (e) => Choice(
              e.key,
              '#${e.value['MaDH'] ?? e.value['MaDT']} · ${e.value['TenKhachHang']}',
            ),
          )
          .toList(),
    ),
    Field('maNV', 'Nhân viên giao nhận', type: 'select', options: workers),
    const Field('ngayHen', 'Ngày giờ hẹn', type: 'datetime'),
    const Field('ghiChu', 'Ghi chú', required: false, type: 'textarea'),
    const Field(
      'kinhDo',
      'Kinh độ (để trống dùng địa chỉ đơn)',
      type: 'number',
      required: false,
      min: -180,
      max: 180,
    ),
    const Field(
      'viDo',
      'Vĩ độ (để trống dùng địa chỉ đơn)',
      type: 'number',
      required: false,
      min: -90,
      max: 90,
    ),
  ]);
  if (v == null || !c.mounted) return;
  final order = orders[v.remove('index') as int];
  v.addAll(first);
  v[kind == 'Giao hàng mua' ? 'maDH' : 'maDT'] =
      order[kind == 'Giao hàng mua' ? 'MaDH' : 'MaDT'];
  v.removeWhere((k, v) => v == null);
  await execute(c, () => api.post('/operations/tasks', v));
}

Widget taskDetail(RestApi api, dynamic id) => RemotePage(
  title: 'Giao nhận #$id',
  load: () => api.get('/operations/tasks/$id'),
  builder: (c, data, reload) {
    final r = record(data), t = record(r['task']), assets = rows(r['assets']);
    final next =
        {
          'Chờ nhận': ['Đã nhận'],
          'Đã nhận': ['Đang thực hiện'],
          'Đang thực hiện': ['Hoàn tất', 'Thất bại'],
        }[t['TrangThai']] ??
        <String>[];
    return [
      ...document(r),
      if (t['ViDo'] != null)
        ActionButton('Chỉ đường trong hệ thống', () => directions(c, t)),
      ActionButton(
        'Ảnh giao nhận',
        () => open(
          c,
          PhotosPage(
            api: api,
            endpoint: '/operations/tasks/$id/photos',
            editable:
                (api.admin || api.delivery) &&
                !['Hoàn tất', 'Thất bại', 'Đã hủy'].contains(t['TrangThai']),
          ),
        ),
      ),
      if (api.admin || api.delivery)
        ...next.map(
          (state) => ActionButton(
            state == 'Đã nhận'
                ? 'Nhận nhiệm vụ'
                : state == 'Đang thực hiện'
                ? 'Bắt đầu giao nhận'
                : state,
            () async {
              JsonMap v = {};
              if (['Hoàn tất', 'Thất bại'].contains(state)) {
                final result = await form(c, 'Kết quả giao nhận', [
                  Field(
                    'ketQua',
                    state == 'Thất bại'
                        ? 'Lý do thất bại'
                        : 'Kết quả thực hiện',
                    type: 'textarea',
                  ),
                  if (state == 'Hoàn tất' && t['MaDT'] != null)
                    ...assets.map(
                      (a) => Field(
                        'plant${a['MaCay']}',
                        'Hiện trạng ${a['MaDinhDanh']}',
                        type: 'textarea',
                      ),
                    ),
                ]);
                if (result == null) return;
                v = result;
              }
              if (!c.mounted) return;
              final checks = assets
                  .map(
                    (a) => {
                      'maCay': a['MaCay'],
                      'tinhTrang': v.remove('plant${a['MaCay']}') ?? '',
                    },
                  )
                  .toList();
              if (await execute(
                c,
                () => api.patch('/operations/tasks/$id', {
                  ...v,
                  'trangThai': state,
                  if (state == 'Hoàn tất' && t['MaDT'] != null)
                    'kiemTra': checks,
                }),
              )) {
                reload();
              }
            },
            question: state == 'Hoàn tất'
                ? 'Xác nhận đã hoàn tất giao/thu hồi thực tế?'
                : null,
          ),
        ),
      if (api.admin && ['Chờ nhận', 'Đã nhận'].contains(t['TrangThai'])) ...[
        ActionButton('Đổi lịch / nhân viên', () async {
          final opts = await employees(api, delivery: true);
          if (!c.mounted) return;
          final v = await form(c, 'Điều chỉnh giao nhận', [
            Field(
              'maNV',
              'Nhân viên giao nhận',
              type: 'select',
              options: opts,
              initial: t['MaNV'],
            ),
            Field(
              'ngayHen',
              'Ngày giờ hẹn',
              type: 'datetime',
              initial: t['NgayHen'],
            ),
          ]);
          if (v != null &&
              c.mounted &&
              await execute(c, () => api.patch('/operations/tasks/$id', v))) {
            reload();
          }
        }),
        ActionButton('Hủy nhiệm vụ', () async {
          final v = await form(c, 'Hủy giao nhận', [
            const Field('ketQua', 'Lý do hủy', type: 'textarea'),
          ]);
          if (v != null &&
              c.mounted &&
              await execute(
                c,
                () => api.patch('/operations/tasks/$id', {
                  ...v,
                  'trangThai': 'Đã hủy',
                }),
              )) {
            reload();
          }
        }),
      ],
    ];
  },
);
Future<void> createCare(BuildContext c, RestApi api) async {
  final assets = rows(await api.get('/operations/assets'));
  final workers = await employees(api);
  if (!c.mounted) return;
  final v = await form(c, 'Lên lịch chăm sóc', [
    Field(
      'maCay',
      'Mã cây',
      type: 'select',
      options: choices(assets, 'MaCay', 'MaDinhDanh'),
    ),
    Field('maNV', 'Nhân viên', type: 'select', options: workers),
    const Field('ngayHen', 'Ngày giờ hẹn', type: 'datetime'),
    const Field('noiDung', 'Nội dung công việc', type: 'textarea'),
    const Field('phiDuKien', 'Phí dự kiến', type: 'number', initial: 0, min: 0),
  ]);
  if (v != null && c.mounted) {
    await execute(c, () => api.post('/operations/care', v));
  }
}

Widget careDetail(RestApi api, dynamic id) => RemotePage(
  title: 'Chăm sóc #$id',
  load: () => api.get('/operations/care/$id'),
  builder: (c, data, reload) {
    final r = record(data), care = record(r['care']);
    final next = {
      'Chờ xác nhận': 'Đã xác nhận',
      'Đã xác nhận': 'Đang thực hiện',
      'Đang thực hiện': 'Hoàn tất',
    }[care['TrangThai']];
    return [
      ...document(r),
      if (care['ViDo'] != null)
        ActionButton('Chỉ đường đến nơi chăm sóc', () => directions(c, care)),
      if (api.customer && care['TrangThai'] == 'Chờ xác nhận')
        ...['Đồng ý lịch và phí', 'Từ chối lịch'].map(
          (label) => ActionButton(label, () async {
            if (await execute(
              c,
              () => api.patch('/operations/care/$id/consent', {
                'agree': label == 'Đồng ý lịch và phí',
              }),
            )) {
              reload();
            }
          }, question: '$label ${money(care['PhiDuKien'])}?'),
        ),
      if (!api.customer && next != null)
        ...[next, 'Đã hủy'].map(
          (s) => ActionButton(
            s,
            () async {
              final v = await form(c, 'Cập nhật lịch chăm sóc', [
                Field(
                  'ketQua',
                  s == 'Đã hủy' ? 'Lý do hủy' : 'Kết quả công việc',
                  type: 'textarea',
                  required: s == 'Hoàn tất' || s == 'Đã hủy',
                ),
                Field(
                  'tinhTrang',
                  'Hiện trạng cây',
                  type: 'textarea',
                  required: s == 'Hoàn tất',
                ),
              ]);
              if (v != null &&
                  c.mounted &&
                  await execute(
                    c,
                    () => api.patch('/operations/care/$id', {
                      ...v,
                      'trangThai': s,
                    }),
                  )) {
                reload();
              }
            },
            question: s == 'Hoàn tất'
                ? 'Xác nhận hoàn tất chăm sóc với phí đã thống nhất ${money(care['PhiDuKien'])}?'
                : null,
          ),
        ),
      if (api.admin &&
          ['Chờ xác nhận', 'Đã xác nhận'].contains(care['TrangThai']))
        ActionButton('Điều chỉnh lịch và phân công', () async {
          final workers = await employees(api);
          if (!c.mounted) return;
          final v = await form(c, 'Điều chỉnh lịch', [
            Field(
              'maNV',
              'Nhân viên',
              type: 'select',
              options: workers,
              initial: care['MaNV'],
            ),
            Field(
              'ngayHen',
              'Ngày giờ hẹn',
              type: 'datetime',
              initial: care['NgayHen'],
            ),
          ]);
          if (v != null &&
              c.mounted &&
              await execute(c, () => api.patch('/operations/care/$id', v))) {
            reload();
          }
        }),
    ];
  },
);
Widget assets(RestApi api) => CollectionPage(
  title: 'Mã cây và hiện trạng',
  load: () => api.get('/operations/assets'),
  actions: (c, _, reload) => [
    if (api.admin)
      ActionButton(
        'Đồng bộ mã cây với tồn kho',
        () async {
          if (await execute(c, () => api.post('/operations/assets/sync'))) {
            reload();
          }
        },
        question: 'Tạo mã định danh cho số cây chưa có mã trong kho?',
      ),
  ],
  onTap: (c, r) => open(c, assetDetail(api, r['MaCay'])),
);
Widget assetDetail(RestApi api, dynamic id) => RemotePage(
  title: 'Hồ sơ cây #$id',
  load: () => api.get('/operations/assets/$id'),
  builder: (c, data, reload) {
    final r = record(data), a = record(r['asset']);
    final mutable = [
      'Trong kho',
      'Chờ kiểm tra',
      'Bảo dưỡng',
      'Ngừng sử dụng',
    ].contains(a['TrangThai']);
    return [
      ...document(r),
      ActionButton(
        'Ảnh kiểm tra',
        () => open(
          c,
          PhotosPage(
            api: api,
            endpoint: '/operations/assets/$id/photos',
            editable:
                !api.customer &&
                !['Đã bán', 'Đã loại'].contains(a['TrangThai']),
          ),
        ),
      ),
      if (!api.customer && !['Đã bán', 'Đã loại'].contains(a['TrangThai']))
        ActionButton('Cập nhật kiểm tra hiện trạng', () async {
          final v = await form(c, 'Kiểm tra cây', [
            Field(
              'tinhTrang',
              'Kết quả kiểm tra',
              type: 'textarea',
              initial: a['TinhTrang'],
            ),
            if (mutable)
              select(
                'trangThai',
                'Trạng thái sau kiểm tra',
                ['Trong kho', 'Bảo dưỡng', 'Ngừng sử dụng'],
                initial: a['TrangThai'] == 'Chờ kiểm tra'
                    ? 'Bảo dưỡng'
                    : a['TrangThai'],
              ),
          ]);
          if (v != null &&
              c.mounted &&
              await confirm(
                c,
                v['trangThai'] == 'Trong kho'
                    ? 'Bạn đã kiểm tra và xác nhận cây đủ điều kiện sử dụng/cho thuê lại?'
                    : 'Lưu kết quả kiểm tra?',
              ) &&
              c.mounted &&
              await execute(
                c,
                () => api.patch('/operations/assets/$id/health', v),
              )) {
            reload();
          }
        }),
    ];
  },
);
