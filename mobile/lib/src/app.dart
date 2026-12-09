import 'package:flutter/material.dart';
import 'auth_api.dart';
import 'auth_screen.dart';
import 'theme.dart';
import 'api.dart';
import 'workspace.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

class GreenApp extends StatefulWidget {
  const GreenApp({super.key, this.api, this.store, this.workspaceApi});
  final AuthApi? api;
  final SessionStore? store;
  final RestApi Function(AuthSession)? workspaceApi;
  @override
  State<GreenApp> createState() => _GreenAppState();
}

class _GreenAppState extends State<GreenApp> {
  late final AuthApi _api = widget.api ?? AuthApi();
  late final SessionStore _store = widget.store ?? const SessionStore();
  AuthSession? _session;
  RestApi? _restApi;
  final _navigator = GlobalKey<NavigatorState>();
  void _setSession(AuthSession? s) {
    _restApi?.close();
    _session = s;
    _restApi = s == null
        ? null
        : widget.workspaceApi?.call(s) ??
              RestApi(s, baseUrl: _api.baseUrl, onExpired: _logout);
  }

  bool _restoring = true;
  String? _storageError;

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    try {
      final session = await _store.read();
      if (mounted) setState(() => _setSession(session));
    } catch (_) {
      if (mounted) {
        setState(
          () => _storageError =
              'Không đọc được phiên đã lưu. Vui lòng đăng nhập lại.',
        );
      }
    } finally {
      if (mounted) setState(() => _restoring = false);
    }
  }

  Future<void> _signedIn(AuthSession session) async {
    await _store.save(session);
    if (mounted) {
      setState(() {
        _setSession(session);
        _storageError = null;
      });
    }
  }

  Future<void> _logout() async {
    await _store.clear();
    if (mounted) {
      _navigator.currentState?.popUntil((r) => r.isFirst);
      setState(() => _setSession(null));
    }
  }

  @override
  void dispose() {
    _restApi?.close();
    if (widget.api == null) _api.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'NHAI’s Green',
    debugShowCheckedModeBanner: false,
    navigatorKey: _navigator,
    locale: const Locale('vi'),
    supportedLocales: const [Locale('vi'), Locale('en')],
    localizationsDelegates: const [
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    theme: appTheme(),
    home: _restoring
        ? const Scaffold(body: Center(child: CircularProgressIndicator()))
        : _session == null
        ? AuthScreen(
            api: _api,
            onSignedIn: _signedIn,
            initialNotice: _storageError,
          )
        : Workspace(
            key: ValueKey(_session!.token),
            api: _restApi!,
            logout: _logout,
          ),
  );
}
