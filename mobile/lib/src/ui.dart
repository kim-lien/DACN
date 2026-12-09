import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'api.dart';
import 'theme.dart';

String money(dynamic v) => NumberFormat.currency(
  locale: 'vi_VN',
  symbol: '₫',
  decimalDigits: 0,
).format(number(v));
String date(dynamic v) {
  final s = '$v';
  final d = DateTime.tryParse(s);
  return d == null
      ? 'Chưa cập nhật'
      : DateFormat(
          s.length <= 10 ? 'dd/MM/yyyy' : 'dd/MM/yyyy HH:mm',
        ).format(d.toLocal());
}

String day(DateTime v) => DateFormat('yyyy-MM-dd').format(v);
String titleOf(JsonMap r) {
  for (final k in [
    'TieuDe',
    'TenSP',
    'MaDinhDanh',
    'TenDichVu',
    'TenDM',
    'TenKho',
    'TenKM',
    'HoTen',
    'TenKhachHang',
    'LoaiCongViec',
    'NoiDung',
    'label',
    'TenNguoiNhan',
  ]) {
    if ('${r[k] ?? ''}'.isNotEmpty) return '${r[k]}';
  }
  return 'Thông tin chi tiết';
}

const labels = <String, String>{
  'counts': 'Tổng quan',
  'personal': 'Công việc của bạn',
  'stock': 'Tình hình kho',
  'customers': 'Khách hàng',
  'employees': 'Nhân viên',
  'products': 'Sản phẩm',
  'purchases': 'Đơn mua',
  'rentals': 'Đơn thuê',
  'tickets': 'Yêu cầu hỗ trợ',
  'available': 'Cây khả dụng',
  'rented': 'Cây đang thuê',
  'maintenance': 'Cây bảo dưỡng',
  'reserved': 'Cây giữ chỗ',
  'assignedTasks': 'Công việc được giao',
  'tasksToday': 'Giao nhận hôm nay',
  'inProgress': 'Đang thực hiện',
  'delivered': 'Đã giao xong',
  'failed': 'Giao nhận thất bại',
  'pickups': 'Thu hồi cây',
  'careToday': 'Chăm sóc hôm nay',
  'careCompleted': 'Đã chăm sóc',
  'overdue': 'Quá hạn',
  'monthly': 'Theo tháng',
  'regions': 'Theo khu vực',
  'Thang': 'Tháng',
  'TinhThanh': 'Tỉnh thành',
  'MaTT': 'Mã thanh toán',
  'LoaiThanhToan': 'Loại thanh toán',
  'PhuongThuc': 'Phương thức',
  'MaDH': 'Mã đơn mua',
  'MaDT': 'Mã đơn thuê',
  'MaDon': 'Mã đơn',
  'MaYC': 'Mã yêu cầu',
  'MaBH': 'Mã phiếu bảo hành',
  'MaDinhDanh': 'Mã cây',
  'MaCayThucTe': 'Mã cây',
  'MaLich': 'Mã lịch hẹn',
  'MaLichCS': 'Mã lịch chăm sóc',
  'MaCongViec': 'Mã công việc',
  'MaHopDong': 'Hợp đồng',
  'TenSP': 'Sản phẩm',
  'TenDM': 'Danh mục',
  'TenKho': 'Kho',
  'TenDichVu': 'Dịch vụ',
  'TenKM': 'Khuyến mãi',
  'LoaiSanPham': 'Loại sản phẩm',
  'HoTen': 'Họ tên',
  'TenKhachHang': 'Khách hàng',
  'TenNhanVien': 'Nhân viên',
  'TenNguoiNhan': 'Người nhận',
  'TenDangNhap': 'Tên đăng nhập',
  'TenVaiTro': 'Vai trò',
  'Email': 'Email',
  'SDT': 'Điện thoại',
  'SoLuong': 'Số lượng',
  'SoLuongTon': 'Tồn kho',
  'SoLuongKhaDung': 'Khả dụng',
  'SoLuongDangThue': 'Đang thuê',
  'SoLuongGiuCho': 'Giữ chỗ',
  'SoLuongBaoDuong': 'Bảo dưỡng',
  'TrangThai': 'Trạng thái',
  'TrangThaiThanhToan': 'Thanh toán',
  'TrangThaiCoc': 'Tiền cọc',
  'TrangThaiQuyetToan': 'Quyết toán',
  'TrangThaiBaoHanh': 'Bảo hành',
  'TrangThaiYeuCau': 'Trạng thái yêu cầu',
  'NhomYeuCau': 'Nhóm yêu cầu',
  'LoaiYeuCau': 'Loại yêu cầu',
  'MucDo': 'Mức độ',
  'TenKenh': 'Kênh tiếp nhận',
  'NgayTao': 'Ngày tạo',
  'NgayDat': 'Ngày đặt',
  'NgayHen': 'Lịch hẹn',
  'NgayBatDau': 'Bắt đầu',
  'NgayKetThuc': 'Kết thúc',
  'NgayKetThucMoi': 'Kết thúc mới',
  'NgayKetThucCu': 'Kết thúc cũ',
  'NgayGiaoThucTe': 'Ngày giao',
  'NgayTraThucTe': 'Ngày trả',
  'NgayHoanTat': 'Hoàn tất',
  'NgayDong': 'Ngày đóng',
  'NgayXacMinh': 'Xác minh',
  'NgayKiemTra': 'Kiểm tra',
  'ThoiGian': 'Thời gian',
  'NgayCapNhat': 'Cập nhật',
  'NgaySinh': 'Ngày sinh',
  'GioiTinh': 'Giới tính',
  'HanPhanHoi': 'Hạn phản hồi',
  'HanXuLy': 'Hạn xử lý',
  'QuaHanPhanHoi': 'Quá hạn phản hồi',
  'QuaHanXuLy': 'Quá hạn xử lý',
  'GoiThue': 'Gói thuê',
  'PhuongThucThanhToan': 'Phương thức thanh toán',
  'MaGiaoDich': 'Mã giao dịch',
  'SoTien': 'Số tiền',
  'TongTien': 'Tổng tiền',
  'DaThanhToan': 'Đã thanh toán',
  'GiaBan': 'Giá bán',
  'GiaThueTheoNgay': 'Giá thuê/ngày',
  'GiaTriCay': 'Giá trị cây',
  'TienCocDuKien': 'Cọc dự kiến',
  'TienCocDaThu': 'Cọc đã thu',
  'TienCoc': 'Tiền cọc',
  'PhiGoiGoc': 'Phí gói',
  'GiamGiaGoi': 'Giảm giá gói',
  'PhiVanChuyen': 'Vận chuyển',
  'PhiKhac': 'Phí khác',
  'PhiDuKien': 'Phí dự kiến',
  'PhiThucTe': 'Phí thực tế',
  'TienBoSung': 'Phí gia hạn',
  'TienBoiThuongDuKien': 'Bồi thường dự kiến',
  'TienBoiThuongChot': 'Bồi thường chốt',
  'SoTienHoanKhach': 'Hoàn khách',
  'SoTienPhaiThuThem': 'Thu thêm',
  'TongChiPhi': 'Tổng chi phí',
  'SoDuQuyetToan': 'Số dư quyết toán',
  'CocDaThu': 'Cọc đã thu',
  'DaHoan': 'Đã hoàn',
  'TienThueThucTe': 'Tiền thuê thực tế',
  'TienThueDuKien': 'Tiền thuê dự kiến',
  'PhiGoi': 'Phí gói',
  'PhiChamSoc': 'Phí chăm sóc',
  'TienBoiThuong': 'Bồi thường',
  'GiaTriCayKhiGiao': 'Giá trị khi giao',
  'ThanhTien': 'Thành tiền',
  'DonGia': 'Đơn giá',
  'DiaChi': 'Địa chỉ',
  'DiaChiChiTiet': 'Địa chỉ chi tiết',
  'QuanHuyen': 'Quận/huyện',
  'PhuongXa': 'Phường/xã',
  'DiaDiem': 'Địa điểm',
  'KinhDo': 'Kinh độ',
  'ViDo': 'Vĩ độ',
  'MacDinh': 'Mặc định',
  'TieuDe': 'Tiêu đề',
  'MoTa': 'Mô tả',
  'NoiDung': 'Nội dung',
  'KetQua': 'Kết quả',
  'KetQuaKiemTra': 'Kết quả kiểm tra',
  'NguyenNhan': 'Nguyên nhân',
  'NguyenNhanHuHong': 'Nguyên nhân hư hỏng',
  'HuongXuLy': 'Hướng xử lý',
  'LyDo': 'Lý do',
  'GhiChu': 'Ghi chú',
  'TinhTrang': 'Hiện trạng',
  'TinhTrangKhiGiao': 'Hiện trạng khi giao',
  'TinhTrangKhiTra': 'Hiện trạng khi trả',
  'TinhTrangHienTai': 'Hiện trạng',
  'TrachNhiem': 'Trách nhiệm',
  'KhachDongYBoiThuong': 'Đồng ý bồi thường',
  'KhachDongYPhi': 'Đồng ý phí',
  'ConQuyenLoi': 'Quyền lợi hợp lệ',
  'MocBatDau': 'Bắt đầu quyền lợi',
  'MocHetHan': 'Hết quyền lợi',
  'HuongDanChamSoc': 'Hướng dẫn chăm sóc',
  'NhuCauAnhSang': 'Ánh sáng',
  'ChieuCao': 'Chiều cao',
  'HanhDong': 'Thao tác',
  'TrangThaiCu': 'Trạng thái cũ',
  'TrangThaiMoi': 'Trạng thái mới',
  'tasks': 'Giao nhận',
  'care': 'Chăm sóc',
  'appointments': 'Lịch hẹn',
  'DonMua': 'Đơn mua',
  'DonThue': 'Đơn thuê',
  'ChamSocHoanTat': 'Chăm sóc hoàn tất',
  'ChamSocQuaHan': 'Chăm sóc quá hạn',
  'GiaoNhanQuaHan': 'Giao nhận quá hạn',
  'CayDangThue': 'Cây đang thuê',
  'TongCay': 'Tổng cây',
  'TyLeSuDung': 'Tỷ lệ sử dụng (%)',
  'DoanhThuBan': 'Doanh thu bán',
  'DoanhThuThue': 'Doanh thu thuê',
  'DongTienRong': 'Dòng tiền ròng',
  'KhuVuc': 'Khu vực',
  'SoDonThue': 'Số đơn thuê',
  'SoCay': 'Số cây',
  'TongYeuCau': 'Tổng yêu cầu',
  'MoiTao': 'Mới tạo',
  'DangXuLy': 'Đang xử lý',
  'DaDong': 'Đã đóng',
  'QuaHan': 'Quá hạn',
  'Cay': 'Cây',
  'SoNgayConLai': 'Số ngày còn lại',
  'order': 'Đơn hàng',
  'items': 'Sản phẩm',
  'history': 'Lịch sử',
  'messages': 'Trao đổi',
  'ticket': 'Yêu cầu',
  'warranty': 'Bảo hành',
  'balance': 'Đối soát',
  'payments': 'Giao dịch',
  'asset': 'Hồ sơ cây',
  'assets': 'Cây liên quan',
  'task': 'Giao nhận',
  'expiring': 'Đơn sắp hết hạn',
  'extensions': 'Gia hạn',
  'revenue': 'Doanh thu',
  'totals': 'Tổng hợp',
  'TrangThaiPhanHoi': 'Phản hồi SLA',
  'TrangThaiXuLy': 'Xử lý SLA',
  'KhoangThoiGian': 'Khoảng thời gian',
};
String valueText(String k, dynamic v) {
  if (v == null || v == '') return 'Chưa cập nhật';
  if (v is bool) return v ? 'Có' : 'Không';
  if (k.startsWith('Ngay') ||
      k.startsWith('ThoiGian') ||
      ['HanPhanHoi', 'HanXuLy'].contains(k) ||
      k.startsWith('Moc')) {
    return date(v);
  }
  if ((k.contains('Tien') ||
          k.startsWith('Gia') ||
          k.startsWith('Phi') ||
          k.startsWith('Coc') ||
          k.contains('DoanhThu') ||
          k == 'DongTienRong' ||
          k == 'SoDuQuyetToan' ||
          k == 'DaThanhToan' ||
          k == 'DaHoan' ||
          k == 'ThanhTien' ||
          k == 'DonGia') &&
      num.tryParse('$v') != null) {
    return money(v);
  }
  return '$v';
}

Widget section(String title, List<Widget> children) => Card(
  elevation: 0,
  margin: const EdgeInsets.only(bottom: 16),
  color: Colors.white,
  child: Padding(
    padding: const EdgeInsets.all(18),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          title,
          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600),
        ),
        const SizedBox(height: 12),
        ...children,
      ],
    ),
  ),
);
Widget facts(JsonMap r) => Column(
  crossAxisAlignment: CrossAxisAlignment.stretch,
  children: r.entries
      .where(
        (e) =>
            labels.containsKey(e.key) &&
            e.value != null &&
            e.value is! Map &&
            e.value is! List,
      )
      .map(
        (e) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 5),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                labels[e.key]!,
                style: const TextStyle(fontSize: 11, color: muted),
              ),
              const SizedBox(height: 3),
              SelectableText(
                valueText(e.key, e.value),
                style: const TextStyle(fontSize: 14),
              ),
            ],
          ),
        ),
      )
      .toList(),
);
List<Widget> document(dynamic v) {
  if (v is List) {
    return rows(v).map((r) => section(titleOf(r), [facts(r)])).toList();
  }
  final r = record(unwrap(v));
  return [
    if (r.entries.any(
      (e) => labels.containsKey(e.key) && e.value is! Map && e.value is! List,
    ))
      section('Thông tin', [facts(r)]),
    ...r.entries
        .where((e) => e.value is Map || e.value is List)
        .map((e) => section(labels[e.key] ?? 'Chi tiết', document(e.value))),
  ];
}

class RowTile extends StatelessWidget {
  const RowTile(this.row, {super.key, this.onTap, this.trailing});
  final JsonMap row;
  final VoidCallback? onTap;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Card(
    elevation: 0,
    color: Colors.white,
    margin: const EdgeInsets.only(bottom: 10),
    child: ListTile(
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      title: Text(
        titleOf(row),
        maxLines: 2,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
      ),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (row['TrangThai'] != null)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Text(
                '${row['TrangThai']}',
                style: const TextStyle(color: green, fontSize: 12),
              ),
            ),
          ...row.entries
              .where(
                (e) =>
                    [
                      'MaDH',
                      'MaDT',
                      'NgayHen',
                      'NgayTao',
                      'TenNhanVien',
                      'TenKhachHang',
                      'DiaChiChiTiet',
                      'NoiDung',
                      'SoTien',
                      'HanXuLy',
                    ].contains(e.key) &&
                    e.value != null,
              )
              .take(3)
              .map(
                (e) => Text(
                  '${labels[e.key]}: ${valueText(e.key, e.value)}',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12, color: muted),
                ),
              ),
        ],
      ),
      trailing:
          trailing ?? (onTap == null ? null : const Icon(Icons.chevron_right)),
      onTap: onTap,
    ),
  );
}

class RemotePage extends StatefulWidget {
  const RemotePage({
    super.key,
    required this.title,
    required this.load,
    required this.builder,
  });
  final String title;
  final Future<dynamic> Function() load;
  final List<Widget> Function(BuildContext, dynamic, VoidCallback) builder;
  @override
  State<RemotePage> createState() => _RemotePageState();
}

class _RemotePageState extends State<RemotePage> {
  late Future<dynamic> future = widget.load();
  void reload() {
    if (mounted) setState(() => future = widget.load());
  }

  @override
  void didUpdateWidget(RemotePage old) {
    super.didUpdateWidget(old);
    if (old.title != widget.title) reload();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.title),
      actions: [
        IconButton(
          tooltip: 'Làm mới',
          onPressed: reload,
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: FutureBuilder<dynamic>(
      future: future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snap.hasError) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.cloud_off_outlined, size: 40, color: muted),
                  const SizedBox(height: 16),
                  Text('${snap.error}', textAlign: TextAlign.center),
                  const SizedBox(height: 16),
                  OutlinedButton(
                    onPressed: reload,
                    child: const Text('Thử lại'),
                  ),
                ],
              ),
            ),
          );
        }
        return RefreshIndicator(
          onRefresh: () async {
            reload();
            try { await future; } catch (_) {}
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
            children: widget.builder(context, snap.data, reload),
          ),
        );
      },
    ),
  );
}

Future<void> open(BuildContext context, Widget page) =>
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => page));
Future<bool> confirm(BuildContext context, String text) async =>
    await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Xác nhận'),
        content: Text(text),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Quay lại'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            style: FilledButton.styleFrom(minimumSize: const Size(90, 44)),
            child: const Text('Xác nhận'),
          ),
        ],
      ),
    ) ??
    false;
void notify(BuildContext c, String message) {
  if (c.mounted) {
    ScaffoldMessenger.of(c).showSnackBar(SnackBar(content: Text(message)));
  }
}

Future<bool> execute(
  BuildContext c,
  Future<dynamic> Function() work, {
  String message = 'Đã cập nhật thành công.',
}) async {
  try {
    await work();
    if (c.mounted) notify(c, message);
    return true;
  } catch (e) {
    if (c.mounted) notify(c, '$e');
    return false;
  }
}

class ActionButton extends StatefulWidget {
  const ActionButton(this.label, this.action, {super.key, this.question});
  final String label;
  final Future<void> Function() action;
  final String? question;
  @override
  State<ActionButton> createState() => _ActionButtonState();
}

class _ActionButtonState extends State<ActionButton> {
  bool busy = false;
  @override
  Widget build(BuildContext c) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: OutlinedButton(
      onPressed: busy
          ? null
          : () async {
              if (widget.question != null &&
                  !await confirm(c, widget.question!)) {
                return;
              }
              if (!mounted) return;
              setState(() => busy = true);
              try {
                await widget.action();
              } catch (e) {
                if (c.mounted) notify(c, '$e');
              } finally {
                if (mounted) setState(() => busy = false);
              }
            },
      child: Text(busy ? 'Đang xử lý…' : widget.label),
    ),
  );
}

class Choice {
  const Choice(this.value, this.label);
  final dynamic value;
  final String label;
}

List<Choice> choices(List<JsonMap> r, String id, String label) =>
    r.map((x) => Choice(x[id], '${x[label] ?? titleOf(x)}')).toList();

class Field {
  const Field(
    this.key,
    this.label, {
    this.type = 'text',
    this.required = true,
    this.options = const [],
    this.initial,
    this.min,
    this.max,
    this.help,
  });
  final String key, label, type;
  final bool required;
  final List<Choice> options;
  final dynamic initial;
  final num? min, max;
  final String? help;
}

Field select(
  String key,
  String label,
  List<String> values, {
  dynamic initial,
  bool required = true,
}) => Field(
  key,
  label,
  type: 'select',
  initial: initial,
  required: required,
  options: values.map((v) => Choice(v, v)).toList(),
);
Future<JsonMap?> form(
  BuildContext c,
  String title,
  List<Field> fields, {
  JsonMap initial = const {},
  String submit = 'Lưu',
}) => Navigator.of(c).push<JsonMap>(
  MaterialPageRoute(
    builder: (_) => EditForm(
      title: title,
      fields: fields,
      initial: initial,
      submit: submit,
    ),
  ),
);

class EditForm extends StatefulWidget {
  const EditForm({
    super.key,
    required this.title,
    required this.fields,
    this.initial = const {},
    this.submit = 'Lưu',
  });
  final String title, submit;
  final List<Field> fields;
  final JsonMap initial;
  @override
  State<EditForm> createState() => _EditFormState();
}

class _EditFormState extends State<EditForm> {
  final key = GlobalKey<FormState>();
  final Map<String, TextEditingController> controllers = {};
  final JsonMap values = {};
  final Map<String, bool> visible = {};
  @override
  void initState() {
    super.initState();
    for (final f in widget.fields) {
      final v = widget.initial[f.key] ?? f.initial;
      values[f.key] = v;
      if (f.type != 'select' && f.type != 'checkbox') {
        controllers[f.key] = TextEditingController(text: v == null ? '' : '$v');
      }
    }
  }

  @override
  void dispose() {
    for (final c in controllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext c) => Scaffold(
    appBar: AppBar(title: Text(widget.title)),
    body: SafeArea(
      child: Form(
        key: key,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            ...widget.fields.map(
              (f) => Padding(
                padding: const EdgeInsets.only(bottom: 18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      '${f.label}${f.required ? ' *' : ''}',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                    const SizedBox(height: 8),
                    field(c, f),
                    if (f.help != null)
                      Text(
                        f.help!,
                        style: const TextStyle(color: muted, fontSize: 12),
                      ),
                  ],
                ),
              ),
            ),
            FilledButton(
              onPressed: () {
                if (!key.currentState!.validate()) return;
                final result = <String, dynamic>{};
                for (final f in widget.fields) {
                  if (f.type == 'checkbox') {
                    result[f.key] = truth(values[f.key]);
                  } else if (f.type == 'select') {
                    result[f.key] = values[f.key];
                  } else {
                    final text = controllers[f.key]!.text;
                    result[f.key] = text.isEmpty
                        ? null
                        : f.type == 'number'
                        ? num.parse(text)
                        : f.type == 'password'
                        ? text
                        : text.trim();
                  }
                }
                Navigator.pop(c, result);
              },
              child: Text(widget.submit),
            ),
          ],
        ),
      ),
    ),
  );
  Widget field(BuildContext c, Field f) {
    if (f.type == 'checkbox') {
      return SwitchListTile(
        contentPadding: EdgeInsets.zero,
        title: Text(f.label),
        value: truth(values[f.key]),
        onChanged: (v) => setState(() => values[f.key] = v),
      );
    }
    if (f.type == 'select') {
      return DropdownButtonFormField<dynamic>(
        initialValue: f.options.any((o) => o.value == values[f.key])
            ? values[f.key]
            : null,
        isExpanded: true,
        items: f.options
            .map(
              (o) => DropdownMenuItem<dynamic>(
                value: o.value,
                child: Text(
                  o.label,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            )
            .toList(),
        onChanged: (v) => values[f.key] = v,
        validator: (v) => f.required && v == null
            ? 'Vui lòng chọn ${f.label.toLowerCase()}.'
            : null,
      );
    }
    final controller = controllers[f.key]!;
    return TextFormField(
      controller: controller,
      obscureText: f.type == 'password' && !(visible[f.key] ?? false),
      maxLines: f.type == 'textarea' ? 4 : 1,
      readOnly: ['date', 'datetime'].contains(f.type),
      onTap: !['date', 'datetime'].contains(f.type)
          ? null
          : () async {
              final old =
                  DateTime.tryParse(controller.text)?.toLocal() ??
                  DateTime.now();
              final d = await showDatePicker(
                context: c,
                initialDate: old,
                firstDate: DateTime(1900),
                lastDate: DateTime(2100),
              );
              if (d == null || !c.mounted) return;
              if (f.type == 'date') {
                controller.text = day(d);
              } else {
                final t = await showTimePicker(
                  context: c,
                  initialTime: TimeOfDay.fromDateTime(old),
                );
                if (t != null) {
                  controller.text = DateTime(
                    d.year,
                    d.month,
                    d.day,
                    t.hour,
                    t.minute,
                  ).toUtc().toIso8601String();
                }
              }
            },
      keyboardType: f.type == 'number'
          ? const TextInputType.numberWithOptions(decimal: true, signed: true)
          : f.type == 'email'
          ? TextInputType.emailAddress
          : TextInputType.text,
      decoration: InputDecoration(
        suffixIcon: f.type == 'password'
            ? IconButton(
                tooltip: 'Hiện/ẩn mật khẩu',
                onPressed: () =>
                    setState(() => visible[f.key] = !(visible[f.key] ?? false)),
                icon: const Icon(Icons.visibility_outlined),
              )
            : ['date', 'datetime'].contains(f.type)
            ? const Icon(Icons.calendar_today_outlined)
            : null,
      ),
      validator: (v) {
        final value = v ?? '';
        if (f.required && value.trim().isEmpty) {
          return 'Vui lòng nhập ${f.label.toLowerCase()}.';
        }
        if (value.isEmpty) return null;
        if (f.type == 'number') {
          final n = num.tryParse(value);
          if (n == null || !n.isFinite) return 'Nhập một số hợp lệ.';
          if (f.min != null && n < f.min! || f.max != null && n > f.max!) {
            return 'Giá trị ngoài phạm vi cho phép.';
          }
        }
        if (f.type == 'email' &&
            !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value)) {
          return 'Email không hợp lệ.';
        }
        if (f.type == 'password' &&
            f.key != 'matKhauCu' &&
            (value.length < 10 || utf8.encode(value).length > 72)) {
          return 'Cần ít nhất 10 ký tự, tối đa 72 byte.';
        }
        return null;
      },
    );
  }
}
