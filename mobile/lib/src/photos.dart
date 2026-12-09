import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'api.dart';
import 'ui.dart';

class PhotosPage extends StatefulWidget {
  const PhotosPage({
    super.key,
    required this.api,
    required this.endpoint,
    this.editable = true,
  });
  final RestApi api;
  final String endpoint;
  final bool editable;
  @override
  State<PhotosPage> createState() => _PhotosPageState();
}

class _PhotosPageState extends State<PhotosPage> {
  final picker = ImagePicker();
  Future<void> upload(
    BuildContext c,
    ImageSource source,
    VoidCallback reload,
  ) async {
    final f = await picker.pickImage(
      source: source,
      maxWidth: 1400,
      maxHeight: 1400,
      imageQuality: 75,
      requestFullMetadata: false,
    );
    if (f == null) return;
    final bytes = await f.readAsBytes();
    if (bytes.length > 1572864) {
      if (c.mounted) notify(c, 'Ảnh vượt 1,5 MB. Chọn ảnh nhỏ hơn.');
      return;
    }
    String mime = 'image/jpeg';
    if (bytes.length > 8 && bytes[0] == 137 && bytes[1] == 80) {
      mime = 'image/png';
    }
    if (bytes.length > 12 &&
        ascii.decode(bytes.sublist(8, 12), allowInvalid: true) == 'WEBP') {
      mime = 'image/webp';
    }
    if (!c.mounted) return;
    if (await execute(
      c,
      () => widget.api.post(widget.endpoint, {
        'dataUrl': 'data:$mime;base64,${base64Encode(bytes)}',
      }),
    )) {
      reload();
    }
  }

  @override
  Widget build(BuildContext c) => RemotePage(
    title: 'Hình ảnh đính kèm',
    load: () => widget.api.get(widget.endpoint),
    builder: (c, data, reload) => [
      if (widget.editable) ...[
        ActionButton(
          'Chọn ảnh từ thư viện',
          () => upload(c, ImageSource.gallery, reload),
        ),
        ActionButton('Chụp ảnh', () => upload(c, ImageSource.camera, reload)),
      ],
      if (rows(data).isEmpty)
        const Padding(
          padding: EdgeInsets.all(24),
          child: Text('Chưa có ảnh đính kèm.'),
        ),
      ...rows(data).map((r) {
        final raw = '${r['dataUrl'] ?? ''}';
        try {
          final bytes = base64Decode(raw.split(',').last);
          return Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: Column(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: Image.memory(
                    bytes,
                    fit: BoxFit.contain,
                    errorBuilder: (_, e, s) =>
                        const Text('Không đọc được ảnh.'),
                  ),
                ),
                if (r['ChuThich'] != null) Text('${r['ChuThich']}'),
              ],
            ),
          );
        } catch (_) {
          return const Text('Ảnh không hợp lệ.');
        }
      }),
    ],
  );
}
