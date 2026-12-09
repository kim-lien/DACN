import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:url_launcher/url_launcher.dart';

const mapTilerKey = String.fromEnvironment('MAPTILER_KEY');

Widget mobileMapTileLayer() {
  if (mapTilerKey.isEmpty) {
    return const ColoredBox(
      color: Color(0xffe8f0e3),
      child: Center(child: Text('Chưa cấu hình MAPTILER_KEY')),
    );
  }
  return TileLayer(
    urlTemplate:
        'https://api.maptiler.com/maps/streets-v4/256/{z}/{x}/{y}.png?key=$mapTilerKey',
    userAgentPackageName: 'com.nhai.green',
  );
}

Widget mobileMapAttribution() => RichAttributionWidget(
  attributions: [
    TextSourceAttribution(
      'MapTiler',
      onTap: () => launchUrl(Uri.parse('https://www.maptiler.com/copyright/')),
    ),
    TextSourceAttribution(
      'OpenStreetMap contributors',
      onTap: () => launchUrl(
        Uri.parse('https://www.openstreetmap.org/copyright'),
      ),
    ),
  ],
);