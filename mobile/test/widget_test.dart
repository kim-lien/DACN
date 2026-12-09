import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile/src/app.dart';
import 'package:mobile/src/api.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:mobile/src/auth_api.dart';

class MemoryStore extends SessionStore {
  AuthSession? session;
  @override
  Future<AuthSession?> read() async => session;
  @override
  Future<void> save(AuthSession value) async {
    session = value;
  }

  @override
  Future<void> clear() async {
    session = null;
  }
}

Future<void> showApp(
  WidgetTester tester, {
  required AuthApi api,
  MemoryStore? store,
  Size size = const Size(390, 844),
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  FlutterSecureStorage.setMockInitialValues({});
  await tester.pumpWidget(GreenApp(api: api, store: store ?? MemoryStore(),workspaceApi:(s)=>RestApi(s,client:MockClient((_)async=>http.Response('{}',200)))));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('empty login is validated without calling the API', (
    tester,
  ) async {
    var requests = 0;
    final api = AuthApi(
      client: MockClient((_) async {
        requests++;
        return http.Response('{}', 500);
      }),
    );
    addTearDown(api.close);
    await showApp(tester, api: api);
    await tester.ensureVisible(find.byType(FilledButton));
    await tester.tap(find.byType(FilledButton));
    await tester.pumpAndSettle();
    expect(find.text('Vui lòng nhập tên đăng nhập.'), findsOneWidget);
    expect(find.text('Vui lòng nhập mật khẩu.'), findsOneWidget);
    expect(requests, 0);
  });

  testWidgets('successful login saves session and logout clears it', (
    tester,
  ) async {
    final store = MemoryStore();
    final api = AuthApi(
      client: MockClient((request) async {
        expect(request.url.path, '/api/auth/login');
        expect(jsonDecode(request.body), {
          'tenDangNhap': 'nhai1',
          'matKhau': 'example-password',
        });
        return http.Response(
          jsonEncode({
            'accessToken': 'test-token',
            'user': {
              'HoTen': 'Nhai',
              'TenDangNhap': 'nhai1',
              'TenVaiTro': 'Khách hàng',
              'Email': 'nhai@example.test',
            },
          }),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'},
        );
      }),
    );
    addTearDown(api.close);
    await showApp(tester, api: api, store: store);
    await tester.enterText(find.byType(TextFormField).at(0), 'nhai1');
    await tester.enterText(
      find.byKey(const ValueKey('password')),
      'example-password',
    );
    await tester.ensureVisible(find.byType(FilledButton));
    await tester.tap(find.byType(FilledButton));
    await tester.pumpAndSettle();
    expect(find.text('Xin chào, Nhai'), findsOneWidget);
    expect(store.session?.token, 'test-token');
    await tester.tap(find.byType(PopupMenuButton<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Đăng xuất'));
    await tester.pumpAndSettle();
    expect(store.session, isNull);
    expect(find.byType(TextFormField), findsNWidgets(2));
  });

  testWidgets('registration rejects mismatched passwords on a small screen', (
    tester,
  ) async {
    var requests = 0;
    final api = AuthApi(
      client: MockClient((_) async {
        requests++;
        return http.Response('{}', 500);
      }),
    );
    addTearDown(api.close);
    await showApp(tester, api: api, size: const Size(320, 568));
    await tester.ensureVisible(find.text('Đăng ký ngay'));
    await tester.tap(find.text('Đăng ký ngay'));
    await tester.pumpAndSettle();
    expect(find.byType(TextFormField), findsNWidgets(6));
    await tester.enterText(find.byType(TextFormField).at(0), 'Nhai');
    await tester.enterText(find.byType(TextFormField).at(1), 'nhai');
    await tester.enterText(
      find.byType(TextFormField).at(2),
      'nhai@example.test',
    );
    await tester.enterText(
      find.byKey(const ValueKey('password')),
      'example-password',
    );
    await tester.enterText(
      find.byKey(const ValueKey('confirmation')),
      'another-password',
    );
    await tester.ensureVisible(find.byType(FilledButton));
    await tester.tap(find.byType(FilledButton));
    await tester.pumpAndSettle();
    expect(find.text('Mật khẩu xác nhận không khớp.'), findsOneWidget);
    expect(requests, 0);
    expect(tester.takeException(), isNull);
  });

  testWidgets('login shows API errors and password visibility is independent', (
    tester,
  ) async {
    final api = AuthApi(
      client: MockClient(
        (_) async => http.Response(
          jsonEncode({'message': 'Tên đăng nhập hoặc mật khẩu không đúng'}),
          401,
          headers: {'content-type': 'application/json; charset=utf-8'},
        ),
      ),
    );
    addTearDown(api.close);
    await showApp(tester, api: api);
    await tester.enterText(find.byType(TextFormField).at(0), 'nhai1');
    await tester.enterText(find.byKey(const ValueKey('password')), 'incorrect');
    await tester.tap(find.byTooltip('Hiện mật khẩu'));
    await tester.pump();
    expect(
      tester.widget<EditableText>(find.byType(EditableText).last).obscureText,
      isFalse,
    );
    await tester.ensureVisible(find.byType(FilledButton));
    await tester.tap(find.byType(FilledButton));
    await tester.pumpAndSettle();
    expect(find.text('Tên đăng nhập hoặc mật khẩu không đúng'), findsOneWidget);
  });

  testWidgets('keyboard and enlarged text do not overflow', (tester) async {
    final api = AuthApi(
      client: MockClient((_) async => http.Response('{}', 500)),
    );
    addTearDown(api.close);
    await showApp(tester, api: api, size: const Size(320, 568));
    tester.platformDispatcher.textScaleFactorTestValue = 1.5;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    tester.view.viewInsets = const FakeViewPadding(bottom: 280);
    addTearDown(tester.view.resetViewInsets);
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byType(FilledButton));
    expect(tester.takeException(), isNull);
  });
}
