import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'api.dart';
import 'ui.dart';
import 'theme.dart';
import 'account.dart';
import 'collection.dart';
import 'geo.dart';
import 'package:latlong2/latlong.dart';

class Cart extends ChangeNotifier {
  Cart(this.userId);
  final dynamic userId;
  final List<JsonMap> items = [];
  bool ready = false;
  final storage = const FlutterSecureStorage();
  String get key => 'nhai.cart.$userId';

  Future<void> load() async {
    final raw = await storage.read(key: key);
    if (raw != null) {
      try {
        items.addAll(rows(jsonDecode(raw)));
      } catch (_) {}
    }
    ready = true;
    notifyListeners();
  }

  Future<void> save() async {
    await storage.write(key: key, value: jsonEncode(items));
    notifyListeners();
  }

  Future<void> add(JsonMap item) async {
    final i = items.indexWhere(
      (r) =>
          r['maSP'] == item['maSP'] &&
          r['loaiGiaoDich'] == item['loaiGiaoDich'] &&
          r['ngayBatDauThue'] == item['ngayBatDauThue'] &&
          r['ngayKetThucThue'] == item['ngayKetThucThue'] &&
          r['goiThue'] == item['goiThue'],
    );
    if (i < 0) {
      items.add(item);
    } else {
      final q = number(items[i]['soLuong']) + number(item['soLuong']);
      if (q > 99) throw const FormatException('Tối đa 99 cây mỗi dòng.');
      items[i]['soLuong'] = q;
    }
    await save();
  }

  List<JsonMap> get payload => items
      .map(
        (r) => {
          for (final k in [
            'maSP',
            'loaiGiaoDich',
            'soLuong',
            'ngayBatDauThue',
            'ngayKetThucThue',
            'goiThue',
            'hinhAnh',
          ])
            if (r[k] != null) k: r[k],
        },
      )
      .toList();
}

Widget productImage(JsonMap p, RestApi api, {double height = 190}) {
  const plantImageByName = <String, String>{
    'Cây Sen Đá': 'cay-sen-da.jpg',
    'Cây Xương Rồng Mini': 'cay-xuong-rong-mini.jpg',
    'Cây Kim Tiền': 'cay-kim-tien.jpg',
    'Cây Trầu Bà': 'cay-trau-ba.jpg',
    'Cây Phát Tài': 'cay-phat-tai.jpg',
    'Cây Lưỡi Hổ': 'cay-luoi-ho.jpg',
    'Cây Bàng Singapore': 'cay-bang-singapore.jpg',
    'Cây Cau Cảnh': 'cay-cau-canh.jpg',
    'Bonsai Tùng La Hán': 'bonsai-tung-la-han.jpg',
    'Bonsai Mai Chiếu Thủy': 'bonsai-mai-chieu-thuy.jpg',
    'Cây Tùng Cổ Thụ': 'cay-tung-co-thu.jpg',
    'Cây Cọ Nhật Trang Trí': 'cay-co-nhat-trang-tri.jpg',
  };

  var raw = '${p['HinhAnh'] ?? p['hinhAnh'] ?? ''}'.trim();

  if (raw.isEmpty || raw == 'null') {
    raw = plantImageByName['${p['TenSP'] ?? p['tenSP'] ?? ''}'.trim()] ??
        plantImageByName[titleOf(p)] ?? '';
  }

  Widget fallback() => Container(
    height: height,
    width: double.infinity,
    color: const Color(0xffe8f0e3),
    alignment: Alignment.center,
    child: const Icon(Icons.spa_outlined, size: 50, color: green),
  );

  if (raw.isEmpty) return fallback();

  final web = const String.fromEnvironment('WEB_URL').trim();
  final apiUri = Uri.tryParse(api.baseUrl);

  if (apiUri == null) return fallback();

  final host = apiUri.host == 'localhost' || apiUri.host == '127.0.0.1'
      ? '10.0.2.2'
      : apiUri.host;

  final origin = web.isNotEmpty
      ? web.replaceFirst(RegExp(r'/+$'), '')
      : apiUri.replace(
          host: host,
          port: 3000,
          path: '',
          query: null,
          fragment: null,
        ).toString().replaceFirst(RegExp(r'/+$'), '');

  final url = raw.startsWith('http://') || raw.startsWith('https://')
      ? raw
      : '$origin${raw.startsWith('/') ? raw : '/images/products/$raw'}';

  return Image.network(
    url,
    height: height,
    width: double.infinity,
    fit: BoxFit.cover,
    errorBuilder: (_, error, stack) {
      debugPrint('Không tải được ảnh: $url · $error');
      return fallback();
    },
  );
}

class CatalogPage extends StatefulWidget {
  const CatalogPage({super.key, required this.api, required this.cart});

  final RestApi api;
  final Cart cart;

  @override
  State<CatalogPage> createState() => _CatalogPageState();
}

class _CatalogPageState extends State<CatalogPage> {
  String search = '', kind = 'Tất cả', sort = 'Mặc định';
  dynamic category;
  bool featured = false;

  @override
  Widget build(BuildContext c) => RemotePage(
    title: 'Khám phá cây xanh',
    load: () async => await Future.wait([
      widget.api.get('/plants'),
      widget.api.get('/categories'),
    ]),
    builder: (c, data, reload) {
      final list = data as List;
      var products = rows(list[0])
          .where(
            (p) =>
                titleOf(p).toLowerCase().contains(search.toLowerCase()) &&
                (category == null || p['MaDM'] == category) &&
                (!featured || truth(p['NoiBat'])) &&
                (kind == 'Tất cả' ||
                    kind == 'Mua' && p['GiaBan'] != null ||
                    kind == 'Thuê' && p['GiaThueTheoNgay'] != null),
          )
          .toList();

      if (sort != 'Mặc định') {
        products.sort(
          (a, b) => sort == 'Tên A–Z'
              ? titleOf(a).compareTo(titleOf(b))
              : sort == 'Giá tăng'
              ? number(
                  a[kind == 'Thuê' ? 'GiaThueTheoNgay' : 'GiaBan'],
                ).compareTo(
                  number(b[kind == 'Thuê' ? 'GiaThueTheoNgay' : 'GiaBan']),
                )
              : number(
                  b[kind == 'Thuê' ? 'GiaThueTheoNgay' : 'GiaBan'],
                ).compareTo(
                  number(a[kind == 'Thuê' ? 'GiaThueTheoNgay' : 'GiaBan']),
                ),
        );
      }

      return [
        TextField(
          decoration: const InputDecoration(
            hintText: 'Tìm cây bạn yêu thích',
            prefixIcon: Icon(Icons.search),
          ),
          onChanged: (v) => setState(() => search = v),
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          children: ['Tất cả', 'Mua', 'Thuê']
              .map(
                (s) => ChoiceChip(
                  label: Text(s),
                  selected: kind == s,
                  onSelected: (_) => setState(() => kind = s),
                ),
              )
              .toList(),
        ),
        DropdownButtonFormField<dynamic>(
          initialValue: category,
          decoration: const InputDecoration(labelText: 'Danh mục'),
          items: [
            const DropdownMenuItem(
              value: null,
              child: Text('Tất cả danh mục'),
            ),
            ...rows(list[1]).map(
              (r) => DropdownMenuItem(
                value: r['MaDM'],
                child: Text('${r['TenDM']}'),
              ),
            ),
          ],
          onChanged: (v) => setState(() => category = v),
        ),
        DropdownButtonFormField<String>(
          initialValue: sort,
          decoration: const InputDecoration(labelText: 'Sắp xếp'),
          items: [
            'Mặc định',
            'Tên A–Z',
            'Giá tăng',
            'Giá giảm',
          ].map((s) => DropdownMenuItem(value: s, child: Text(s))).toList(),
          onChanged: (v) => setState(() => sort = v!),
        ),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Chỉ sản phẩm nổi bật'),
          value: featured,
          onChanged: (v) => setState(() => featured = v),
        ),
        if (products.isEmpty) const Text('Chưa có cây phù hợp.'),
        ...products.map(
          (p) => Card(
            elevation: 0,
            color: Colors.white,
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () =>
                  open(c, productDetail(widget.api, widget.cart, p['MaSP'])),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  productImage(p, widget.api),
                  Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          titleOf(p),
                          style: const TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 8),
                        if (p['GiaBan'] != null)
                          Text('Mua: ${money(p['GiaBan'])}'),
                        if (p['GiaThueTheoNgay'] != null)
                          Text('Thuê: ${money(p['GiaThueTheoNgay'])}/ngày'),
                        Text(
                          'Còn ${number(p['SoLuongKhaDung'])} cây',
                          style: const TextStyle(color: muted, fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ];
    },
  );
}

Widget productDetail(RestApi api, Cart cart, dynamic id) => RemotePage(
  title: 'Chi tiết cây',
  load: () => api.get('/plants/$id'),
  builder: (c, data, reload) {
    final p = record(unwrap(data));

    return [
      ClipRRect(
        borderRadius: BorderRadius.circular(14),
        child: productImage(p, api, height: 250),
      ),
      const SizedBox(height: 16),
      section(titleOf(p), [facts(p)]),
      if (api.customer && number(p['SoLuongKhaDung']) > 0)
        ActionButton('Chọn mua hoặc thuê', () async {
          final modes = [
            if (p['GiaBan'] != null && p['LoaiSanPham'] != 'Thuê') 'Mua',
            if (p['GiaThueTheoNgay'] != null && p['LoaiSanPham'] != 'Bán')
              'Thuê',
          ];

          final mode = await form(c, 'Hình thức và số lượng', [
            select('loaiGiaoDich', 'Hình thức', modes, initial: modes.first),
            Field(
              'soLuong',
              'Số lượng',
              type: 'number',
              initial: 1,
              min: 1,
              max: number(p['SoLuongKhaDung']).clamp(1, 99),
            ),
          ]);

          if (mode == null || !c.mounted) return;

          if (number(mode['soLuong']) % 1 != 0) {
            notify(c, 'Số lượng phải là số nguyên.');
            return;
          }

          if (mode['loaiGiaoDich'] == 'Thuê') {
            final rental = await form(c, 'Thời gian thuê', [
              Field(
                'ngayBatDauThue',
                'Ngày bắt đầu',
                type: 'date',
                initial: day(DateTime.now()),
              ),
              const Field('ngayKetThucThue', 'Ngày kết thúc', type: 'date'),
              select(
                'goiThue',
                'Gói thuê',
                ['Cơ bản', 'Cao cấp'],
                initial: 'Cơ bản',
              ),
            ]);

            if (rental == null || !c.mounted) return;

            final start = DateTime.parse(rental['ngayBatDauThue']);
            final end = DateTime.parse(rental['ngayKetThucThue']);
            final days = end.difference(start).inDays;

            if (start.isBefore(DateUtils.dateOnly(DateTime.now())) ||
                days < 1 ||
                days > 365 ||
                rental['goiThue'] == 'Cao cấp' && days < 15) {
              notify(
                c,
                'Thuê 1–365 ngày; gói Cao cấp ít nhất 15 ngày. Ngày bắt đầu không ở quá khứ.',
              );
              return;
            }

            mode.addAll(rental);
          }

          mode.addAll({
            'maSP': p['MaSP'],
            'tenSP': p['TenSP'],
            'hinhAnh': p['HinhAnh'],
          });

          if (!c.mounted) return;

          await execute(
            c,
            () => cart.add(mode),
            message: 'Đã thêm cây vào giỏ hàng.',
          );
        }),
    ];
  },
);

class CartPage extends StatefulWidget {
  const CartPage({super.key, required this.api, required this.cart});

  final RestApi api;
  final Cart cart;

  @override
  State<CartPage> createState() => _CartPageState();
}

class _CartPageState extends State<CartPage> {
  @override
  Widget build(BuildContext c) => ListenableBuilder(
    listenable: widget.cart,
    builder: (c, _) => Scaffold(
      appBar: AppBar(title: const Text('Giỏ hàng')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (!widget.cart.ready) const LinearProgressIndicator(),
          if (widget.cart.ready && widget.cart.items.isEmpty)
            const Padding(
              padding: EdgeInsets.all(40),
              child: Text(
                'Giỏ hàng đang trống. Khám phá cây xanh để bắt đầu.',
                textAlign: TextAlign.center,
              ),
            ),
          ...widget.cart.items.asMap().entries.map((entry) {
            final i = entry.key;
            final r = entry.value;

            return section('${r['tenSP']}', [
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: productImage(r, widget.api, height: 180),
              ),
              const SizedBox(height: 10),
              Text('${r['loaiGiaoDich']} · ${r['goiThue'] ?? ''}'),
              if (r['ngayBatDauThue'] != null)
                Text(
                  '${date(r['ngayBatDauThue'])} – ${date(r['ngayKetThucThue'])}',
                ),
              Row(
                children: [
                  IconButton(
                    tooltip: 'Giảm số lượng',
                    onPressed: number(r['soLuong']) <= 1
                        ? null
                        : () async {
                            r['soLuong'] = number(r['soLuong']) - 1;
                            await execute(c, widget.cart.save);
                          },
                    icon: const Icon(Icons.remove_circle_outline),
                  ),
                  Text('${r['soLuong']}'),
                  IconButton(
                    tooltip: 'Tăng số lượng',
                    onPressed: number(r['soLuong']) >= 99
                        ? null
                        : () async {
                            r['soLuong'] = number(r['soLuong']) + 1;
                            await execute(c, widget.cart.save);
                          },
                    icon: const Icon(Icons.add_circle_outline),
                  ),
                  const Spacer(),
                  IconButton(
                    tooltip: 'Xóa khỏi giỏ',
                    onPressed: () async {
                      widget.cart.items.removeAt(i);
                      await execute(c, widget.cart.save);
                    },
                    icon: const Icon(Icons.delete_outline),
                  ),
                ],
              ),
            ]);
          }),
          if (widget.cart.items.isNotEmpty)
            ActionButton(
              'Tiếp tục thanh toán',
              () => open(c, CheckoutPage(api: widget.api, cart: widget.cart)),
            ),
        ],
      ),
    ),
  );
}

class CheckoutPage extends StatefulWidget {
  const CheckoutPage({super.key, required this.api, required this.cart});

  final RestApi api;
  final Cart cart;

  @override
  State<CheckoutPage> createState() => _CheckoutPageState();
}

class _CheckoutPageState extends State<CheckoutPage> {
  dynamic address, promotion;
  String payment = 'Chuyển khoản', note = '';
  JsonMap? quote;
  String? signature;
  bool submitting = false;

  @override
  Widget build(BuildContext c) => RemotePage(
    title: 'Thanh toán',
    load: () async => await Future.wait([
      widget.api.get('/addresses'),
      widget.api.get('/catalog/promotions'),
    ]),
    builder: (c, data, reload) {
      final list = data as List;
      final all = rows(list[0]);

      JsonMap? selectedAddress;

      for (final item in all) {
        if (item['MaDiaChi'] == address) {
          selectedAddress = item;
          break;
        }
      }

      final LatLng? addressPoint =
          selectedAddress != null &&
              number(selectedAddress['ViDo']) != 0 &&
              number(selectedAddress['KinhDo']) != 0
          ? LatLng(
              number(selectedAddress['ViDo']).toDouble(),
              number(selectedAddress['KinhDo']).toDouble(),
            )
          : null;

      return [
        section('Thông tin giao nhận', [
          DropdownButtonFormField<dynamic>(
            initialValue: address,
            decoration: const InputDecoration(labelText: 'Địa chỉ giao hàng'),
            isExpanded: true,
            items: all
                .map(
                  (a) => DropdownMenuItem(
                    value: a['MaDiaChi'],
                    child: Text(
                      '${a['TenNguoiNhan']} · ${a['DiaChiChiTiet']}',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                )
                .toList(),
            onChanged: (v) => setState(() => address = v),
          ),
          TextButton(
            onPressed: () async {
              await open(c, addresses(widget.api));
              reload();
            },
            child: const Text('Thêm hoặc sửa địa chỉ'),
          ),
          if (addressPoint != null)
            section('Vị trí giao hàng', [
              MobileLocationPicker(
                api: widget.api,
                value: addressPoint,
                onChanged: (point) async {
                  await widget.api.put('/addresses/$address', {
                    'tenNguoiNhan': selectedAddress!['TenNguoiNhan'],
                    'soDienThoai': selectedAddress['SDT'],
                    'tinhThanh': selectedAddress['TinhThanh'],
                    'quanHuyen': selectedAddress['QuanHuyen'],
                    'phuongXa': selectedAddress['PhuongXa'],
                    'diaChiChiTiet': selectedAddress['DiaChiChiTiet'],
                    'macDinh': truth(selectedAddress['MacDinh']),
                    'viDo': point.latitude,
                    'kinhDo': point.longitude,
                  });
                },
              ),
            ]),
          TextField(
            maxLength: 500,
            decoration: const InputDecoration(labelText: 'Ghi chú giao hàng'),
            onChanged: (v) => note = v,
          ),
        ]),
        section('Ưu đãi và thanh toán', [
          DropdownButtonFormField<dynamic>(
            initialValue: promotion,
            decoration: const InputDecoration(labelText: 'Khuyến mãi'),
            items: [
              const DropdownMenuItem(
                value: null,
                child: Text('Không dùng ưu đãi'),
              ),
              ...rows(list[1]).map(
                (p) => DropdownMenuItem(
                  value: p['MaKM'],
                  child: Text('${p['TenKM']}', maxLines: 2),
                ),
              ),
            ],
            onChanged: (v) => setState(() {
              promotion = v;
              quote = null;
            }),
          ),
          DropdownButtonFormField<String>(
            initialValue: payment,
            decoration: const InputDecoration(labelText: 'Phương thức'),
            items: [
              'Chuyển khoản',
              'Thanh toán khi nhận hàng',
            ].map((s) => DropdownMenuItem(value: s, child: Text(s))).toList(),
            onChanged: (v) => setState(() => payment = v!),
          ),
          const SizedBox(height: 12),
          const Text(
            'Thanh toán sẽ được ghi nhận sau khi cửa hàng đối soát thực tế.',
            style: TextStyle(color: muted, fontSize: 12),
          ),
        ]),
        ActionButton('Xem báo giá chính thức', () async {
          try {
            final payload = widget.cart.payload;

            final q = await widget.api.post('/checkout/quote', {
              'items': payload,
              'maKM': promotion,
            });

            if (mounted) {
              setState(() {
                quote = record(q);
                signature = jsonEncode(payload);
              });
            }
          } catch (e) {
            if (c.mounted) notify(c, '$e');
          }
        }),
        if (quote != null)
          section('Báo giá từ cửa hàng', [
            for (final e in {
              'purchase': 'Tiền mua cây',
              'rental': 'Tiền thuê',
              'deposit': 'Tiền cọc',
              'packages': 'Phí gói',
              'discount': 'Đã giảm',
              'total': 'Tổng cần thanh toán',
            }.entries)
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(e.value),
                trailing: Text(money(quote![e.key])),
              ),
            ...rows(quote!['lines']).map(
              (line) => ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text('${line['tenSP']}'),
                subtitle: Text(
                  '${line['loaiGiaoDich']} · ${line['soLuong']} cây',
                ),
                trailing: Text(
                  money(
                    number(line['amount']) +
                        number(line['deposit']) +
                        number(line['packageFee']),
                  ),
                ),
              ),
            ),
          ]),
        if (quote != null)
          ActionButton('Xác nhận đặt hàng', () async {
            if (submitting) return;

            if (signature != jsonEncode(widget.cart.payload)) {
              setState(() => quote = null);
              notify(c, 'Giỏ hàng đã thay đổi. Vui lòng báo giá lại.');
              return;
            }

            final a = all.where((r) => r['MaDiaChi'] == address).firstOrNull;

            if (a == null) {
              notify(c, 'Chọn địa chỉ giao hàng.');
              return;
            }

            if (!await confirm(
                  c,
                  'Đặt hàng với tổng tiền ${money(quote!['total'])}?',
                ) ||
                !c.mounted) {
              return;
            }

            setState(() => submitting = true);

            try {
              final result = record(
                unwrap(
                  await widget.api.post('/checkout/place-order', {
                    'items': widget.cart.payload,
                    'maDiaChi': address,
                    'maKM': promotion,
                    'quoteHash': quote!['hash'],
                    'paymentMethod': payment,
                    'delivery': {
                      ...addressInput(a),
                      'ghiChu': note,
                      'hinhThucNhan': 'Giao tận nơi',
                    },
                  }),
                ),
              );

              widget.cart.items.clear();
              await widget.cart.save();

              if (!c.mounted) return;

              await showDialog<void>(
                context: c,
                builder: (d) => AlertDialog(
                  title: const Text('Đặt hàng thành công'),
                  content: Text(
                    'Đơn mua: ${result['maDH'] ?? 'Không có'}\nĐơn thuê: ${(result['maDTs'] as List? ?? []).join(', ')}\nTheo dõi tiến độ tại Đơn hàng.',
                  ),
                  actions: [
                    TextButton(
                      onPressed: () => Navigator.pop(d),
                      child: const Text('Đã hiểu'),
                    ),
                  ],
                ),
              );

              if (c.mounted) Navigator.pop(c);
            } catch (e) {
              if (c.mounted) {
                notify(c, '$e');
                setState(() => quote = null);
              }
            } finally {
              if (mounted) setState(() => submitting = false);
            }
          }),
      ];
    },
  );
}

Widget purchases(RestApi api) => CollectionPage(
  title: api.customer ? 'Đơn hàng của tôi' : 'Đơn mua hàng',
  load: () =>
      api.get(api.customer ? '/checkout/my-orders' : '/operations/orders'),
  onTap: (c, r) async {
    if (api.customer && r['LoaiDon'] == 'Thuê') {
      await open(c, rentalDetail(api, r['MaDon']));
    } else {
      await open(c, purchaseDetail(api, r['MaDH'] ?? r['MaDon']));
    }
  },
);

Future<List<Choice>> employees(RestApi api, {bool delivery = false}) async =>
    choices(
      rows(await api.get('/operations/employees'))
          .where(
            (r) =>
                r['TenVaiTro'] ==
                (delivery ? 'Nhân viên giao nhận' : 'Nhân viên'),
          )
          .toList(),
      'MaNV',
      'HoTen',
    );

Widget purchaseDetail(RestApi api, dynamic id) => RemotePage(
  title: 'Đơn mua #$id',
  load: () => Future.wait([
    api.get('/operations/orders/$id'),
    api.get('/operations/gis'),
    api.get('/operations/tasks'),
  ]),
  builder: (c, data, reload) {
    final list = data as List;
    final r = record(list[0]);
    final o = record(r['order']);
    final gis = record(list[1]);

    final tasks = rows(list[2])
        .where((t) => number(t['MaDH']) == number(id))
        .toList();

    final tracking = rows(
      gis['points'],
    ).where((p) => number(p['maDH']) == number(id)).toList();

    final next = {
      'Chờ xác nhận': 'Đã xác nhận',
      'Đã xác nhận': 'Đang chuẩn bị',
      'Đang chuẩn bị': 'Đang giao',
      'Đang giao': 'Đã giao',
    }[o['TrangThai']];

    return [
      ...document(r),
      section('Theo dõi giao nhận', [
        ...tasks.map(
          (t) => ListTile(
            title: Text('${t['LoaiCongViec']} · ${t['TrangThai']}'),
            subtitle: Text(
              'Nhân viên: ${t['TenNhanVien'] ?? 'Chưa có'}\n'
              'Ngày dự kiến: ${date(t['NgayHen'])}\n'
              'Ngày hoàn tất: ${t['NgayHoanTat'] == null ? 'Chưa có' : date(t['NgayHoanTat'])}\n'
              'Điểm giao: ${t['DiaChi'] ?? ''}',
            ),
          ),
        ),
        if (tasks.isEmpty) const Text('Chưa được phân công giao nhận.'),
        DeliveryTrackingMap(points: tracking),
        const Text(
          'Ghim bản đồ thể hiện điểm giao nhận, không phải vị trí GPS nhân viên.',
        ),
      ]),
      if (api.admin)
        ActionButton('Phân công nhân viên', () async {
          final options = await employees(api);

          if (!c.mounted) return;

          final v = await form(c, 'Phân công đơn mua', [
            Field('maNV', 'Nhân viên', type: 'select', options: options),
          ]);

          if (v != null &&
              c.mounted &&
              await execute(
                c,
                () => api.patch('/operations/orders/$id/assign', v),
              )) {
            reload();
          }
        }),
      if (!api.customer && next != null)
        ActionButton(
          'Chuyển sang $next',
          () async {
            if (await execute(
              c,
              () => api.patch('/orders/$id/status', {'trangThai': next}),
            )) {
              reload();
            }
          },
          question: 'Xác nhận chuyển đơn sang $next?',
        ),
      if (!api.customer && !['Đã giao', 'Đã hủy'].contains(o['TrangThai']))
        ActionButton(
          'Hủy đơn mua',
          () async {
            if (await execute(
              c,
              () => api.patch('/orders/$id/status', {'trangThai': 'Đã hủy'}),
            )) {
              reload();
            }
          },
          question: 'Hủy đơn và giải phóng cây đã giữ chỗ?',
        ),
    ];
  },
);

Widget rentals(RestApi api) => CollectionPage(
  title: 'Hợp đồng thuê cây',
  load: () => api.get('/operations/rentals'),
  onTap: (c, r) => open(c, rentalDetail(api, r['MaDT'])),
);

Widget rentalDetail(RestApi api, dynamic id) => RemotePage(
  title: 'Hợp đồng thuê #$id',
  load: () => Future.wait([
    api.get('/operations/rentals/$id'),
    api.get('/operations/gis'),
    api.get('/operations/tasks'),
  ]),
  builder: (c, data, reload) {
    final list = data as List;
    final r = record(list[0]);
    final o = record(r['order']);
    final gis = record(list[1]);

    final tasks = rows(list[2])
        .where((t) => number(t['MaDT']) == number(id))
        .toList();

    final tracking = rows(
      gis['points'],
    ).where((p) => number(p['maDT']) == number(id)).toList();

    final next = {
      'Chờ xác nhận': 'Đã xác nhận',
      'Đã xác nhận': 'Đang thuê',
      'Đang thuê': 'Chờ trả cây',
      'Chờ trả cây': 'Đã trả',
    }[o['TrangThai']];

    return [
      ...document(r),
      section('Theo dõi giao nhận', [
        ...tasks.map(
          (t) => ListTile(
            title: Text('${t['LoaiCongViec']} · ${t['TrangThai']}'),
            subtitle: Text(
              'Nhân viên: ${t['TenNhanVien'] ?? 'Chưa có'}\n'
              'Ngày dự kiến: ${date(t['NgayHen'])}\n'
              'Ngày hoàn tất: ${t['NgayHoanTat'] == null ? 'Chưa có' : date(t['NgayHoanTat'])}\n'
              'Điểm giao: ${t['DiaChi'] ?? ''}',
            ),
          ),
        ),
        if (tasks.isEmpty) const Text('Chưa được phân công giao nhận.'),
        DeliveryTrackingMap(points: tracking),
        const Text(
          'Ghim bản đồ thể hiện điểm giao nhận, không phải vị trí GPS nhân viên.',
        ),
      ]),
      ActionButton(
        'Kiểm tra và quyết toán',
        () => open(c, settlement(api, id)),
      ),
      if (api.customer && o['TrangThai'] == 'Đang thuê')
        ActionButton('Yêu cầu gia hạn', () async {
          final v = await form(c, 'Gia hạn hợp đồng', [
            const Field('ngayKetThucMoi', 'Ngày kết thúc mới', type: 'date'),
          ]);

          if (v == null) return;

          final q = record(
            await api.post('/operations/rentals/$id/extension-quote', v),
          );

          if (!c.mounted ||
              !await confirm(
                c,
                'Gia hạn ${q['soNgay']} ngày, phí bổ sung ${money(q['tienBoSung'])}?',
              ) ||
              !c.mounted) {
            return;
          }

          if (await execute(
            c,
            () => api.post('/operations/rentals/$id/extensions', {
              ...v,
              'tienDaXacNhan': q['tienBoSung'],
            }),
          )) {
            reload();
          }
        }),
      if (api.admin)
        ActionButton('Phân công xử lý', () async {
          final opts = await employees(api);

          if (!c.mounted) return;

          final v = await form(c, 'Phân công đơn thuê', [
            Field('maNV', 'Nhân viên', type: 'select', options: opts),
          ]);

          if (v != null &&
              c.mounted &&
              await execute(
                c,
                () => api.patch('/rentals/$id/assign', v),
              )) {
            reload();
          }
        }),
      if (!api.customer && next != null)
        ActionButton(
          'Chuyển sang $next',
          () async {
            if (await execute(
              c,
              () => api.patch('/rentals/$id/status', {'trangThai': next}),
            )) {
              reload();
            }
          },
          question:
              'Chuyển đơn thuê sang $next? Backend sẽ kiểm tra điều kiện thanh toán và giao nhận.',
        ),
      if (!api.customer &&
          ['Chờ xác nhận', 'Đã xác nhận'].contains(o['TrangThai']))
        ActionButton(
          'Hủy đơn thuê',
          () async {
            if (await execute(
              c,
              () => api.patch('/rentals/$id/status', {'trangThai': 'Đã hủy'}),
            )) {
              reload();
            }
          },
          question: 'Xác nhận hủy đơn thuê này?',
        ),
      if (api.admin)
        ActionButton('Chuyển địa điểm sử dụng', () async {
          final addresses = rows(
            await api.get('/operations/rentals/$id/addresses'),
          );

          if (!c.mounted) return;

          final v = await form(c, 'Chọn địa chỉ mới', [
            Field(
              'maDiaChi',
              'Địa chỉ khách hàng',
              type: 'select',
              options: choices(addresses, 'MaDiaChi', 'DiaChiChiTiet'),
            ),
          ]);

          if (v != null &&
              c.mounted &&
              await confirm(
                c,
                'Chuyển địa điểm sử dụng và cập nhật các công việc liên quan?',
              ) &&
              c.mounted &&
              await execute(
                c,
                () => api.patch('/operations/rentals/$id/location', v),
              )) {
            reload();
          }
        }),
    ];
  },
);

Widget settlement(RestApi api, dynamic id) => RemotePage(
  title: 'Quyết toán thuê #$id',
  load: () => api.get('/rentals/$id/settlement'),
  builder: (c, data, reload) {
    final r = record(data);
    final o = record(r['order']);

    return [
      ...document(r),
      ...rows(r['items']).map(
        (item) => section(
          '${item['TenSP']} · ${item['MaCayThucTe'] ?? ''}',
          [
            if (!api.customer && o['TrangThai'] == 'Chờ trả cây')
              ActionButton('Ghi nhận kiểm tra trả cây', () async {
                final v = await form(c, 'Kiểm tra cây', [
                  const Field(
                    'tinhTrang',
                    'Tình trạng cây',
                    type: 'textarea',
                  ),
                  const Field(
                    'nguyenNhan',
                    'Nguyên nhân',
                    type: 'textarea',
                    required: false,
                  ),
                  select('trachNhiem', 'Trách nhiệm', [
                    'Không có lỗi',
                    'Lỗi cửa hàng',
                    'Lỗi khách hàng',
                    'Tranh chấp',
                  ]),
                  Field(
                    'tienBoiThuong',
                    'Bồi thường dự kiến',
                    type: 'number',
                    initial: 0,
                    min: 0,
                    max: number(item['GiaTriCayKhiGiao']),
                  ),
                ]);

                if (v != null &&
                    c.mounted &&
                    await execute(
                      c,
                      () => api.patch('/rentals/$id/inspection', {
                        ...v,
                        'maCTDT': item['MaCTDT'],
                      }),
                    )) {
                  reload();
                }
              }),
            if (api.customer &&
                item['TrachNhiem'] == 'Lỗi khách hàng' &&
                !truth(item['KhachDongYBoiThuong']))
              ...['Đồng ý bồi thường', 'Tranh chấp bồi thường'].map(
                (label) => ActionButton(
                  label,
                  () async {
                    if (await execute(
                      c,
                      () => api.patch(
                        '/rentals/$id/items/${item['MaCTDT']}/compensation',
                        {'agree': label == 'Đồng ý bồi thường'},
                      ),
                    )) {
                      reload();
                    }
                  },
                  question:
                      '$label với mức ${money(item['TienBoiThuongDuKien'])}?',
                ),
              ),
          ],
        ),
      ),
      if (!api.customer)
        ActionButton(
          'Tính quyết toán',
          () async {
            if (await execute(
              c,
              () => api.patch('/rentals/$id/settle'),
            )) {
              reload();
            }
          },
          question:
              'Tính quyết toán theo kết quả kiểm tra và giao dịch thực tế?',
        ),
    ];
  },
);

Widget extensions(RestApi api) => CollectionPage(
  title: 'Gia hạn thuê',
  load: () => api.get('/operations/extensions'),
  onTap: (c, r) => open(
    c,
    RemotePage(
      title: 'Gia hạn #${r['MaGiaHan']}',
      load: () => Future.value(r),
      builder: (c, data, reload) => [
        section('Yêu cầu gia hạn', [facts(record(data))]),
        if (api.admin && r['TrangThai'] == 'Chờ duyệt')
          ...['Duyệt gia hạn', 'Từ chối'].map(
            (label) => ActionButton(
              label,
              () async {
                JsonMap v = {};

                if (label == 'Từ chối') {
                  final result = await form(c, 'Lý do từ chối', [
                    const Field('lyDo', 'Lý do', type: 'textarea'),
                  ]);

                  if (result == null) return;
                  v = result;
                }

                if (!c.mounted) return;

                if (await execute(
                      c,
                      () => api.patch(
                        '/operations/extensions/${r['MaGiaHan']}',
                        {...v, 'agree': label == 'Duyệt gia hạn'},
                      ),
                    ) &&
                    c.mounted) {
                  Navigator.pop(c);
                }
              },
              question: label == 'Duyệt gia hạn'
                  ? 'Duyệt và tạo khoản tiền thuê bổ sung ${money(r['TienBoSung'])}?'
                  : null,
            ),
          ),
      ],
    ),
  ),
);