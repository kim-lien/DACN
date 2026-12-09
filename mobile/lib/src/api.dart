import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'auth_api.dart';

typedef JsonMap = Map<String, dynamic>;
JsonMap record(dynamic value) =>
    value is Map ? Map<String, dynamic>.from(value) : {};
dynamic unwrap(dynamic value) =>
    value is Map && value.containsKey('data') ? value['data'] : value;
List<JsonMap> rows(dynamic value) {
  final v = unwrap(value);
  if (v is List) return v.whereType<Map>().map(record).toList();
  if (v is Map) {
    for (final key in ['rows', 'items', 'points']) {
      if (v[key] is List) return rows(v[key]);
    }
  }
  return [];
}

num number(dynamic value) => value is num ? value : num.tryParse('$value') ?? 0;
bool truth(dynamic value) => value == true || value == 1;

class RestApi {
  RestApi(this.session, {String? baseUrl, http.Client? client, this.onExpired})
    : baseUrl = baseUrl ?? defaultApiUrl,
      client = client ?? http.Client();
  final AuthSession session;
  final String baseUrl;
  final http.Client client;
  final Future<void> Function()? onExpired;
  bool _expired = false;
  Future<dynamic> request(
    String path, {
    String method = 'GET',
    dynamic body,
    bool text = false,
  }) async {
    try {
      final req = http.Request(
        method,
        Uri.parse('${baseUrl.replaceFirst(RegExp(r'/+$'), '')}$path'),
      );
      req.headers.addAll({
        'Authorization': 'Bearer ${session.token}',
        'Content-Type': 'application/json',
      });
      if (body != null) req.body = jsonEncode(body);
      final res = await http.Response.fromStream(
        await client.send(req).timeout(const Duration(seconds: 25)),
      ).timeout(const Duration(seconds: 25));
      final raw = utf8.decode(res.bodyBytes);
      dynamic data;
      try {
        data = jsonDecode(raw);
      } on FormatException {
        data = null;
      }
      if (res.statusCode == 401 && !_expired) {
        _expired = true;
        await onExpired?.call();
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        final message = record(data)['message'];
        throw AuthFailure(
          res.statusCode == 401
              ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
              : message is List
              ? message.join('\n')
              : message is String
              ? message
              : 'Máy chủ chưa xử lý được yêu cầu (${res.statusCode}).',
        );
      }
      if (text) return raw;
      if (data == null && res.statusCode != 204) {
        throw const AuthFailure('Phản hồi từ máy chủ không hợp lệ.');
      }
      return data;
    } on TimeoutException {
      throw const AuthFailure('Kết nối quá lâu. Kéo xuống để thử lại.');
    } on http.ClientException {
      throw const AuthFailure(
        'Không kết nối được máy chủ. Kiểm tra mạng và địa chỉ API.',
      );
    }
  }

  Future<dynamic> get(String path) => request(path);
  Future<dynamic> post(String path, [dynamic body = const {}]) =>
      request(path, method: 'POST', body: body);
  Future<dynamic> patch(String path, [dynamic body = const {}]) =>
      request(path, method: 'PATCH', body: body);
  Future<dynamic> put(String path, dynamic body) =>
      request(path, method: 'PUT', body: body);
  Future<dynamic> delete(String path) => request(path, method: 'DELETE');
  void close() => client.close();
  String get role => session.role;
  bool get admin => role == 'Quản trị viên';
  bool get staff => role == 'Nhân viên';
  bool get customer => role == 'Khách hàng';
  bool get delivery => role == 'Nhân viên giao nhận';
}
