import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/src/auth_api.dart';

String tokenWithExpiry(int expiry) =>
    'header.${base64Url.encode(utf8.encode(jsonEncode({'exp': expiry})))}.signature';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const store = SessionStore();
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));
  test('saved session is restored and cleared on logout', () async {
    final token = tokenWithExpiry(
      DateTime.now().millisecondsSinceEpoch ~/ 1000 + 3600,
    );
    await store.save(AuthSession(token: token, user: {'HoTen': 'Nhai'}));
    expect((await store.read())?.name, 'Nhai');
    await store.clear();
    expect(await store.read(), isNull);
  });
  test('expired session is discarded', () async {
    await store.save(
      AuthSession(token: tokenWithExpiry(1), user: {'HoTen': 'Nhai'}),
    );
    expect(await store.read(), isNull);
    expect(
      await const FlutterSecureStorage().read(key: 'nhai.auth.session'),
      isNull,
    );
  });
  test('malformed cached token is discarded without crashing', () async {
    await store.save(const AuthSession(token: 'invalid', user: {}));
    expect(await store.read(), isNull);
  });
}
