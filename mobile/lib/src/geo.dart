import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'api.dart';
import 'ui.dart';
import 'work.dart';
import 'map_tiles.dart';

class MobileLocationPicker extends StatefulWidget {
  const MobileLocationPicker({
    super.key,
    required this.api,
    this.value,
    required this.onChanged,
  });

  final RestApi api;
  final LatLng? value;
  final ValueChanged<LatLng> onChanged;

  @override
  State<MobileLocationPicker> createState() => _MobileLocationPickerState();
}

class _MobileLocationPickerState extends State<MobileLocationPicker> {
  late final MapController controller = MapController();
  late LatLng selected = widget.value ?? const LatLng(10.7769, 106.7009);

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  Future<void> searchAddress(BuildContext context) async {
    final values = await form(context, 'Tìm địa điểm', [
      const Field('q', 'Tên đường, địa chỉ'),
    ]);
    if (values == null) return;
    try {
      final results = rows(
        await widget.api.get(
          '/operations/geocode?q=${Uri.encodeQueryComponent(values['q'])}',
        ),
      );
      if (!context.mounted) return;
      if (results.isEmpty) {
        notify(context, 'Không tìm thấy địa điểm.');
        return;
      }
      final point = results.first;
      final picked = LatLng(
        number(point['lat']).toDouble(),
        number(point['lng']).toDouble(),
      );
      setState(() => selected = picked);
      controller.move(picked, 15);
      widget.onChanged(picked);
    } catch (error) {
      if (context.mounted) {
        notify(context, error.toString());
      }
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      ActionButton('Tìm địa điểm trên bản đồ', () => searchAddress(context)),
      SizedBox(
        height: 320,
        child: FlutterMap(
          mapController: controller,
          options: MapOptions(
            initialCenter: selected,
            initialZoom: widget.value == null ? 12 : 15,
            onTap: (_, point) {
              setState(() => selected = point);
              controller.move(point, controller.camera.zoom);
              widget.onChanged(point);
            },
          ),
          children: [
            mobileMapTileLayer(),
            MarkerLayer(
              markers: [
                Marker(
                  point: selected,
                  width: 44,
                  height: 44,
                  child: const Icon(
                    Icons.location_on,
                    color: Color(0xff315b3d),
                    size: 44,
                  ),
                ),
              ],
            ),
            mobileMapAttribution(),
          ],
        ),
      ),
      Text(
        'Vĩ độ: ${selected.latitude.toStringAsFixed(6)} · Kinh độ: ${selected.longitude.toStringAsFixed(6)}',
        style: Theme.of(context).textTheme.bodySmall,
      ),
    ],
  );
}

class DeliveryTrackingMap extends StatelessWidget {
  const DeliveryTrackingMap({super.key, required this.points});
  final List<JsonMap> points;

  @override
  Widget build(BuildContext context) {
    if (points.isEmpty) {
      return const Text(
        'Chưa có công việc giao nhận đang được ghi nhận cho đơn này.',
      );
    }
    final markers = points
        .where((p) => p['lat'] != null && p['lng'] != null)
        .map(
          (p) => Marker(
            point: LatLng(
              number(p['lat']).toDouble(),
              number(p['lng']).toDouble(),
            ),
            width: 44,
            height: 44,
            child: Tooltip(
              message: '${p['kind']} · ${p['status'] ?? ''}',
              child: const Icon(
                Icons.delivery_dining,
                color: Color(0xff315b3d),
                size: 40,
              ),
            ),
          ),
        )
        .toList();
    final center = markers.isEmpty
        ? const LatLng(10.7769, 106.7009)
        : markers.first.point;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SizedBox(
          height: 300,
          child: FlutterMap(
            options: MapOptions(initialCenter: center, initialZoom: 14),
            children: [
              mobileMapTileLayer(),
              MarkerLayer(markers: markers),
              mobileMapAttribution(),
            ],
          ),
        ),
        const SizedBox(height: 8),
        for (final p in points)
          Text(
            '${p['kind']} · ${p['status'] ?? 'Chưa cập nhật'}'
            '${p['address'] == null ? '' : ' · ${p['address']}'}',
          ),
      ],
    );
  }
}

class GeoPage extends StatefulWidget {
  const GeoPage({super.key, required this.api, required this.follow});
  final RestApi api;
  final Future<void> Function(BuildContext, String) follow;
  @override
  State<GeoPage> createState() => _GeoPageState();
}

class _GeoPageState extends State<GeoPage> {
  final controller = MapController();
  JsonMap filters = {};
  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext c) => RemotePage(
    key: ValueKey(filters.toString()),
    title: 'Bản đồ cây và lịch trình',
    load: () => widget.api.get(
      '/operations/gis?${Uri(queryParameters: filters.map((k, v) => MapEntry(k, '$v'))).query}',
    ),
    builder: (c, data, reload) {
      final points = rows(
        record(data)['points'],
      ).where((r) => r['lat'] != null && r['lng'] != null).toList();
      final kinds = points.map((p) => '${p['kind']}').toSet().toList();
      return [
        ActionButton('Tìm địa điểm', () async {
          final q = await form(c, 'Tìm địa điểm', [
            const Field('q', 'Tên đường, địa chỉ'),
          ]);
          if (q == null) return;
          final results = rows(
            await widget.api.get(
              '/operations/geocode?q=${Uri.encodeQueryComponent(q['q'])}',
            ),
          );
          if (!c.mounted) return;
          if (results.isEmpty) {
            notify(c, 'Không tìm thấy địa điểm.');
            return;
          }
          final pick = await form(c, 'Chọn địa điểm', [
            Field(
              'place',
              'Kết quả',
              type: 'select',
              options: [
                for (var i = 0; i < results.length; i++)
                  Choice(i, '${results[i]['label']}'),
              ],
            ),
          ]);
          if (pick != null) {
            final p = results[number(pick['place']).toInt()];
            controller.move(
              LatLng(number(p['lat']).toDouble(), number(p['lng']).toDouble()),
              15,
            );
          }
        }),
        ActionButton('Bộ lọc bản đồ', () async {
          final v = await form(c, 'Lọc địa điểm', [
            const Field('q', 'Tên hoặc địa chỉ', required: false),
            select('kind', 'Loại địa điểm', kinds, required: false),
            const Field('date', 'Ngày lịch hẹn', type: 'date', required: false),
            const Field('state', 'Trạng thái', required: false),
            const Field(
              'lat',
              'Vĩ độ tâm',
              type: 'number',
              required: false,
              min: -90,
              max: 90,
            ),
            const Field(
              'lng',
              'Kinh độ tâm',
              type: 'number',
              required: false,
              min: -180,
              max: 180,
            ),
            const Field(
              'radius',
              'Bán kính (km)',
              type: 'number',
              required: false,
              min: 0.1,
              max: 500,
            ),
          ], initial: filters);
          if (v != null && mounted) {
            setState(
              () => filters = Map.fromEntries(
                v.entries.where((e) => e.value != null),
              ),
            );
          }
        }),
        if (filters.isNotEmpty)
          TextButton(
            onPressed: () => setState(() => filters = {}),
            child: const Text('Xóa bộ lọc'),
          ),
        Text('${points.length} địa điểm · chạm ghim để xem chi tiết'),
        SizedBox(
          height: 420,
          child: FlutterMap(
            mapController: controller,
            options: MapOptions(
              initialCenter: points.isEmpty
                  ? const LatLng(10.7769, 106.7009)
                  : LatLng(
                      number(points.first['lat']).toDouble(),
                      number(points.first['lng']).toDouble(),
                    ),
              initialZoom: 11,
            ),
            children: [
              mobileMapTileLayer(),
              MarkerLayer(
                markers: [
                  for (final p in points)
                    Marker(
                      point: LatLng(
                        number(p['lat']).toDouble(),
                        number(p['lng']).toDouble(),
                      ),
                      width: 44,
                      height: 44,
                      child: IconButton(
                        tooltip: '${p['label']}',
                        icon: const Icon(
                          Icons.location_on,
                          color: Color(0xff315b3d),
                          size: 36,
                        ),
                        onPressed: () => showPoint(c, p, reload),
                      ),
                    ),
                ],
              ),
              mobileMapAttribution(),
            ],
          ),
        ),
        for (final p in points)
          ListTile(
            title: Text('${p['label']}'),
            subtitle: Text('${p['kind']} · ${p['address'] ?? ''}'),
            onTap: () => showPoint(c, p, reload),
          ),
      ];
    },
  );
  Future<void> showPoint(BuildContext c, JsonMap p, VoidCallback reload) =>
      open(
        c,
        Scaffold(
          appBar: AppBar(title: Text('${p['kind']}')),
          body: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Text('${p['label']}', style: Theme.of(c).textTheme.titleLarge),
              Text('${p['address'] ?? ''}'),
              if (p['status'] != null) Text('${p['status']}'),
              if (p['date'] != null) Text(date(p['date'])),
              ActionButton(
                'Chỉ đường',
                () => directions(c, {'ViDo': p['lat'], 'KinhDo': p['lng']}),
              ),
              if (p['link'] != null)
                ActionButton(
                  'Mở hồ sơ liên quan',
                  () => widget.follow(c, '${p['link']}'),
                ),
              if (widget.api.admin &&
                  ('${p['id']}'.startsWith('address-') ||
                      '${p['id']}'.startsWith('rental-')))
                ActionButton('Cập nhật tọa độ', () async {
                  final v = await form(
                    c,
                    'Tọa độ địa điểm',
                    [
                      const Field(
                        'viDo',
                        'Vĩ độ',
                        type: 'number',
                        min: -90,
                        max: 90,
                      ),
                      const Field(
                        'kinhDo',
                        'Kinh độ',
                        type: 'number',
                        min: -180,
                        max: 180,
                      ),
                    ],
                    initial: {'viDo': p['lat'], 'kinhDo': p['lng']},
                  );
                  if (v == null) return;
                  final parts = '${p['id']}'.split('-');
                  await widget.api.patch(
                    '/operations/locations/${parts[0]}/${parts[1]}',
                    v,
                  );
                  reload();
                  if (c.mounted) Navigator.pop(c);
                }),
            ],
          ),
        ),
      );
}