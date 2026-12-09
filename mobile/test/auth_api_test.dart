import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile/src/auth_api.dart';

void main() {
  test(
    'registration sends the backend field names and preserves password',
    () async {
      final body = {
        'hoTen': 'Nhai',
        'tenDangNhap': 'nhai',
        'email': 'nhai@example.test',
        'sdt': '',
        'matKhau': '1234567890',
      };
      final api = AuthApi(
        baseUrl: 'https://example.test/api/',
        client: MockClient((request) async {
          expect(
            request.url.toString(),
            'https://example.test/api/auth/register',
          );
          expect(jsonDecode(request.body), body);
          return http.Response('{"success":true}', 201);
        }),
      );
      addTearDown(api.close);
      await api.register(body);
    },
  );
  test('network failure becomes a readable error', () async {
    final api = AuthApi(
      client: MockClient((_) async => throw http.ClientException('offline')),
    );
    addTearDown(api.close);
    await expectLater(
      api.login('nhai', 'password'),
      throwsA(
        isA<AuthFailure>().having(
          (e) => e.message,
          'message',
          contains('Không kết nối'),
        ),
      ),
    );
  });
  test('malformed successful login is rejected', () async {
    final api = AuthApi(
      client: MockClient((_) async => http.Response('{}', 200)),
    );
    addTearDown(api.close);
    await expectLater(
      api.login('nhai', 'password'),
      throwsA(isA<AuthFailure>()),
    );
  });
}
