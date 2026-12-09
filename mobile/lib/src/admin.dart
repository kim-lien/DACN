import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';
import 'api.dart';
import 'ui.dart';
import 'collection.dart';

class ManagePage extends StatefulWidget {
  const ManagePage({
    super.key,
    required this.api,
    required this.section,
    required this.title,
  });
  final RestApi api;
  final String section, title;
  @override
  State<ManagePage> createState() => _ManagePageState();
}

class _ManagePageState extends State<ManagePage> {
  int page = 1;
  String query = '';
  Future<void> edit(BuildContext c, JsonMap meta, JsonMap? row) async {
    final creating = row == null, refs = record(meta['refs']);
    final fields = rows(meta['fields'])
        .where((f) => creating || f['key'] != 'TenDangNhap')
        .where(
          (f) =>
              creating ||
              widget.section != 'inventory' ||
              !['MaKho', 'MaSP'].contains(f['key']),
        )
        .map((f) {
          final key = '${f['key']}', ref = f['ref'];
          return Field(
            key,
            '${f['label']}',
            type: ref != null ? 'select' : (f['type']=='datetime-local'?'datetime':'${f['type'] ?? 'text'}'),
            required:
                (creating && ['TenDangNhap', 'MatKhauMoi'].contains(key)) ||
                truth(f['required']),
            options: ref != null
                ? rows(
                    refs[ref],
                  ).map((r) => Choice(r['value'], '${r['label']}')).toList()
                : (f['options'] as List? ?? [])
                      .map((v) => Choice(v, '$v'))
                      .toList(),
            min: f['min'] as num?,
            max: f['max'] as num?,
          );
        })
        .toList();
    if (widget.section == 'inventory') {
      fields.add(const Field('reason', 'Lý do điều chỉnh', type: 'textarea'));
    }
    final body = await form(
      c,
      creating
          ? 'Thêm ${widget.title.toLowerCase()}'
          : 'Cập nhật ${widget.title.toLowerCase()}',
      fields,
      initial: row ?? {},
    );
    if (body == null || !c.mounted) return;
    if (body['MatKhauMoi'] == null) body.remove('MatKhauMoi');
    await widget.api.request(
      '/admin/manage/${widget.section}${creating ? '' : '/${row[meta['id']]}'}',
      method: creating ? 'POST' : 'PATCH',
      body: body,
    );
  }

  @override
  Widget build(BuildContext c) => RemotePage(
    key: ValueKey('${widget.section}:$page:$query'),
    title: widget.title,
    load: () => widget.api.get(
      '/admin/manage/${widget.section}?page=$page&q=${Uri.encodeQueryComponent(query)}',
    ),
    builder: (c, data, reload) {
      final m = record(data), list = rows(m['rows']);
      return [
        TextField(
          decoration: const InputDecoration(
            labelText: 'Tìm kiếm',
            suffixIcon: Icon(Icons.search),
          ),
          onSubmitted: (v) => setState(() {
            query = v;
            page = 1;
          }),
        ),
        ActionButton('Thêm mới', () async {
          await edit(c, m, null);
          reload();
        }),
        for (final row in list)
          Card(
            child: RowTile(
              row,
              onTap: () async {
                await execute(c, () async {
                  await edit(c, m, row);
                });
                reload();
              },
            ),
          ),
        if (list.isEmpty) const Text('Chưa có dữ liệu.'),
        Row(
          children: [
            IconButton(
              onPressed: page > 1 ? () => setState(() => page--) : null,
              icon: const Icon(Icons.chevron_left),
            ),
            Expanded(
              child: Text(
                'Trang $page · ${m['count'] ?? 0} bản ghi',
                textAlign: TextAlign.center,
              ),
            ),
            IconButton(
              onPressed: page * 20 < number(m['count'])
                  ? () => setState(() => page++)
                  : null,
              icon: const Icon(Icons.chevron_right),
            ),
          ],
        ),
      ];
    },
  );
}

Widget payments(RestApi api) => CollectionPage(
  title: 'Thanh toán và hoàn tiền',
  load: () => api.get('/payments'),
  onTap: (c, r) => open(
    c,
    RemotePage(
      title: 'Thanh toán #${r['MaTT']}',
      load: () async => r,
      builder: (c, _, reload) => [
        facts(r),
        if (r['TrangThai'] != 'Đã thanh toán' &&
            r['TrangThai'] != 'Đã hoàn tiền')
          ActionButton('Xác nhận đã đối soát', () async {
            final refund = [
              'Hoàn cọc',
              'Hoàn tiền',
            ].contains(r['LoaiThanhToan']);
            final v = await form(
              c,
              refund ? 'Xác nhận tiền đã hoàn' : 'Xác nhận tiền đã nhận',
              [
                Field(
                  'maGiaoDich',
                  'Mã giao dịch',
                  required: [
                    'Chuyển khoản',
                    'VNPay',
                    'MoMo',
                  ].contains(r['PhuongThuc']),
                ),
                const Field(
                  'ghiChu',
                  'Ghi chú',
                  type: 'textarea',
                  required: false,
                ),
              ],
            );
            if (v == null || !c.mounted) return;
            if (!await confirm(
              c,
              '${refund ? 'Đã hoàn' : 'Đã nhận'} đúng ${money(r['SoTien'])} và đối chiếu chứng từ?',
            )) {
              return;
            }
            await api.patch('/payments/${r['MaTT']}/confirm', {
              ...v,
              if (refund) 'xacNhanHoanTien': true,
            });
            if (c.mounted) Navigator.pop(c);
          }),
      ],
    ),
  ),
);

class ReportsPage extends StatefulWidget {
  const ReportsPage({super.key, required this.api});
  final RestApi api;
  @override
  State<ReportsPage> createState() => _ReportsPageState();
}

class _ReportsPageState extends State<ReportsPage> {
  String from = day(DateTime(DateTime.now().year, DateTime.now().month)),
      to = day(DateTime.now());
  String get query => 'from=$from&to=$to';
  @override
  Widget build(BuildContext c) => RemotePage(
    key: ValueKey(query),
    title: 'Báo cáo hoạt động',
    load: () => widget.api.get('/operations/reports?$query'),
    builder: (c, data, reload) => [
      Text('${date(from)} – ${date(to)}'),
      ActionButton('Chọn khoảng thời gian', () async {
        final r = await showDateRangePicker(
          context: c,
          firstDate: DateTime(2020),
          lastDate: DateTime(2100),
          initialDateRange: DateTimeRange(
            start: DateTime.parse(from),
            end: DateTime.parse(to),
          ),
        );
        if (r != null && mounted) {
          setState(() {
            from = day(r.start);
            to = day(r.end);
          });
        }
      }),
      ...document(data),
      for (final kind in {
        'summary': 'Tổng hợp',
        'monthly': 'Theo tháng',
        'regions': 'Theo khu vực',
        'tickets': 'Yêu cầu hỗ trợ',
      }.entries)
        ActionButton('Xuất CSV · ${kind.value}', () async {
          final csv = await widget.api.request(
            '/operations/reports/export?$query&kind=${kind.key}',
            text: true,
          );
          if (!c.mounted) return;
          final box = c.findRenderObject() as RenderBox?;
          await SharePlus.instance.share(
            ShareParams(
              files: [
                XFile.fromData(utf8.encode('\uFEFF$csv'), mimeType: 'text/csv'),
              ],
              fileNameOverrides: ['nhai-${kind.key}-$to.csv'],
              sharePositionOrigin: box == null
                  ? null
                  : box.localToGlobal(Offset.zero) & box.size,
            ),
          );
        }),
    ],
  );
}
