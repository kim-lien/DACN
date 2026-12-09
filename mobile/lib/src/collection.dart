import 'package:flutter/material.dart';
import 'api.dart';
import 'ui.dart';
import 'theme.dart';

class CollectionPage extends StatefulWidget {
  const CollectionPage({
    super.key,
    required this.title,
    required this.load,
    this.onTap,
    this.onCreate,
    this.actions,
  });
  final String title;
  final Future<dynamic> Function() load;
  final Future<void> Function(BuildContext, JsonMap)? onTap;
  final Future<void> Function(BuildContext)? onCreate;
  final List<Widget> Function(BuildContext, dynamic, VoidCallback)? actions;
  @override
  State<CollectionPage> createState() => _CollectionPageState();
}

class _CollectionPageState extends State<CollectionPage> {
  String search = '', status = '';
  @override
  Widget build(BuildContext c) => RemotePage(
    title: widget.title,
    load: widget.load,
    builder: (c, data, reload) {
      final all = rows(data);
      final statuses =
          all
              .map((r) => '${r['TrangThai'] ?? ''}')
              .where((s) => s.isNotEmpty)
              .toSet()
              .toList()
            ..sort();
      final filtered = all
          .where(
            (r) =>
                (status.isEmpty || r['TrangThai'] == status) &&
                r.values
                    .where((v) => v is String || v is num)
                    .join(' ')
                    .toLowerCase()
                    .contains(search.toLowerCase()),
          )
          .toList();
      return [
        if (widget.onCreate != null)
          ActionButton('Thêm mới', () async {
            await widget.onCreate!(c);
            reload();
          }),
        ...?widget.actions?.call(c, data, reload),
        TextField(
          decoration: const InputDecoration(
            hintText: 'Tìm kiếm…',
            prefixIcon: Icon(Icons.search),
          ),
          onChanged: (v) => setState(() => search = v),
        ),
        if (statuses.isNotEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: DropdownButtonFormField<String>(
              initialValue: status,
              decoration: const InputDecoration(labelText: 'Trạng thái'),
              items: [
                const DropdownMenuItem(value: '', child: Text('Tất cả')),
                ...statuses.map(
                  (s) => DropdownMenuItem(value: s, child: Text(s)),
                ),
              ],
              onChanged: (v) => setState(() => status = v ?? ''),
            ),
          ),
        const SizedBox(height: 12),
        Text(
          '${filtered.length} mục',
          style: const TextStyle(color: muted, fontSize: 12),
        ),
        const SizedBox(height: 8),
        if (filtered.isEmpty)
          const Padding(
            padding: EdgeInsets.all(32),
            child: Text(
              'Chưa có dữ liệu phù hợp.',
              textAlign: TextAlign.center,
            ),
          ),
        ...filtered.map(
          (r) => RowTile(
            r,
            onTap: widget.onTap == null
                ? null
                : () async {
                    await widget.onTap!(c, r);
                    reload();
                  },
          ),
        ),
      ];
    },
  );
}
