import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

String get defaultApiUrl => const String.fromEnvironment('API_URL').isNotEmpty
    ? const String.fromEnvironment('API_URL')
    : !kIsWeb && defaultTargetPlatform == TargetPlatform.android
    ? 'http://10.0.2.2:3001/api'
    : 'http://localhost:3001/api';

class AuthFailure implements Exception {
  const AuthFailure(this.message);
  final String message;
  @override
  String toString() => message;
}

class AuthSession {
  const AuthSession({required this.token, required this.user});
  final String token;
  final Map<String, dynamic> user;
  String get name => user['HoTen'] as String? ?? '';
  String get role => user['TenVaiTro'] as String? ?? '';
}

class AuthApi {
  AuthApi({http.Client? client, String? baseUrl})
    : _client = client ?? http.Client(),
      baseUrl = (baseUrl ?? defaultApiUrl).replaceFirst(RegExp(r'/+$'), '');
  final http.Client _client;
  final String baseUrl;

  Future<Map<String, dynamic>> _post(
    String path,
    Map<String, dynamic> body,
  ) async {
    try {
      final response = await _client
          .post(
            Uri.parse('$baseUrl$path'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 20));
      Map<String, dynamic>? data;
      try {
        final decoded = jsonDecode(utf8.decode(response.bodyBytes));
        if (decoded is Map<String, dynamic>) data = decoded;
      } on FormatException {
        /* A proxy may return HTML rather than JSON. */
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        final message = data?['message'];
        throw AuthFailure(
          message is String
              ? message
              : message is List
              ? message.join('\n')
              : 'Không thể xử lý yêu cầu. Vui lòng thử lại.',
        );
      }
      if (data == null) {
        throw const AuthFailure('Phản hồi từ máy chủ không hợp lệ.');
      }
      return data;
    } on TimeoutException {
      throw const AuthFailure('Kết nối quá lâu. Vui lòng thử lại.');
    } on http.ClientException {
      throw const AuthFailure(
        'Không kết nối được máy chủ. Kiểm tra mạng và địa chỉ API.',
      );
    }
  }

  Future<AuthSession> login(String username, String password) async {
    final data = await _post('/auth/login', {
      'tenDangNhap': username.trim(),
      'matKhau': password,
    });
    if (data['accessToken'] is! String ||
        data['user'] is! Map<String, dynamic>) {
      throw const AuthFailure('Thông tin đăng nhập trả về không hợp lệ.');
    }
    return AuthSession(token: data['accessToken'], user: data['user']);
  }

  Future<void> register(Map<String, dynamic> body) async {
    await _post('/auth/register', body);
  }

  void close() => _client.close();
}

class SessionStore {
  const SessionStore();
  static const _storage = FlutterSecureStorage();
  static const _key = 'nhai.auth.session';
  Future<void> save(AuthSession session) => _storage.write(
    key: _key,
    value: jsonEncode({'token': session.token, 'user': session.user}),
  );
  Future<AuthSession?> read() async {
    final raw = await _storage.read(key: _key);
    if (raw == null) return null;
    try {
      final data = jsonDecode(raw) as Map<String, dynamic>;
      final token = data['token'] as String;
      final payload =
          jsonDecode(
                utf8.decode(
                  base64Url.decode(base64Url.normalize(token.split('.')[1])),
                ),
              )
              as Map<String, dynamic>;
      final expires = payload['exp'];
      if (expires is! num ||
          expires * 1000 <= DateTime.now().millisecondsSinceEpoch) {
        await clear();
        return null;
      }
      return AuthSession(
        token: token,
        user: data['user'] as Map<String, dynamic>,
      );
    } on FormatException {
      await clear();
      return null;
    } on TypeError {
      await clear();
      return null;
    } on RangeError {
      await clear();
      return null;
    }
  }

  Future<void> clear() => _storage.delete(key: _key);
}
