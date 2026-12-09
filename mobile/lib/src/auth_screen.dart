import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'auth_api.dart';
import 'theme.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({
    super.key,
    required this.api,
    required this.onSignedIn,
    this.initialNotice,
  });
  final AuthApi api;
  final Future<void> Function(AuthSession session) onSignedIn;
  final String? initialNotice;
  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController(), _username = TextEditingController();
  final _email = TextEditingController(), _phone = TextEditingController();
  final _password = TextEditingController(),
      _confirmation = TextEditingController();
  bool _registering = false,
      _busy = false,
      _showPassword = false,
      _showConfirmation = false;
  String? _error;
  late String? _notice = widget.initialNotice;
  @override
  void dispose() {
    for (final controller in [
      _name,
      _username,
      _email,
      _phone,
      _password,
      _confirmation,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  void _switch() {
    if (_busy) return;
    FocusScope.of(context).unfocus();
    _form.currentState?.reset();
    setState(() {
      _registering = !_registering;
      _error = null;
      _notice = null;
      _showPassword = false;
      _showConfirmation = false;
      _password.clear();
      _confirmation.clear();
    });
  }

  Future<void> _submit() async {
    if (_busy || !(_form.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
      _notice = null;
    });
    try {
      if (_registering) {
        await widget.api.register({
          'hoTen': _name.text.trim(),
          'tenDangNhap': _username.text.trim(),
          'email': _email.text.trim(),
          'sdt': _phone.text.trim(),
          'matKhau': _password.text,
        });
        if (!mounted) return;
        final username = _username.text;
        _form.currentState?.reset();
        setState(() {
          _registering = false;
          _username.text = username;
          _password.clear();
          _confirmation.clear();
          _showPassword = false;
          _notice = 'Tạo tài khoản thành công. Đăng nhập để bắt đầu nhé!';
        });
      } else {
        final session = await widget.api.login(_username.text, _password.text);
        if (!mounted) return;
        try {
          await widget.onSignedIn(session);
        } catch (_) {
          throw const AuthFailure(
            'Không lưu được phiên đăng nhập. Vui lòng thử lại.',
          );
        }
        TextInput.finishAutofillContext();
      }
    } on AuthFailure catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (_) {
      if (mounted) setState(() => _error = 'Có lỗi xảy ra. Vui lòng thử lại.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String? _validatePassword(String? value) {
    if (value == null || value.isEmpty) return 'Vui lòng nhập mật khẩu.';
    if (_registering && value.length < 10) {
      return 'Mật khẩu cần ít nhất 10 ký tự.';
    }
    if (_registering && utf8.encode(value).length > 72) {
      return 'Mật khẩu không được vượt quá 72 byte.';
    }
    return null;
  }

  Widget _field({
    required String label,
    required Widget child,
    bool optional = false,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 18),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text.rich(
          TextSpan(
            text: label,
            children: [
              TextSpan(
                text: optional ? ' (không bắt buộc)' : ' *',
                style: TextStyle(
                  color: optional ? muted : green,
                  fontSize: optional ? 11 : 13,
                ),
              ),
            ],
          ),
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
        ),
        const SizedBox(height: 8),
        child,
      ],
    ),
  );
  Widget _passwordField({bool confirmation = false}) {
    final visible = confirmation ? _showConfirmation : _showPassword;
    final label = confirmation ? 'Xác nhận mật khẩu' : 'Mật khẩu';
    return _field(
      label: label,
      child: TextFormField(
        key: ValueKey(confirmation ? 'confirmation' : 'password'),
        controller: confirmation ? _confirmation : _password,
        obscureText: !visible,
        enabled: !_busy,
        autocorrect: false,
        enableSuggestions: false,
        autofillHints: [
          confirmation || _registering
              ? AutofillHints.newPassword
              : AutofillHints.password,
        ],
        textInputAction: _registering && !confirmation
            ? TextInputAction.next
            : TextInputAction.done,
        onFieldSubmitted: (_) {
          if (!_registering || confirmation) _submit();
        },
        validator: confirmation
            ? (value) => value == null || value.isEmpty
                  ? 'Vui lòng nhập lại mật khẩu.'
                  : value != _password.text
                  ? 'Mật khẩu xác nhận không khớp.'
                  : null
            : _validatePassword,
        decoration: InputDecoration(
          hintText: confirmation
              ? 'Nhập lại mật khẩu'
              : _registering
              ? 'Ít nhất 10 ký tự'
              : 'Nhập mật khẩu',
          suffixIcon: IconButton(
            tooltip: '${visible ? 'Ẩn' : 'Hiện'} ${label.toLowerCase()}',
            onPressed: _busy
                ? null
                : () => setState(() {
                    if (confirmation) {
                      _showConfirmation = !visible;
                    } else {
                      _showPassword = !visible;
                    }
                  }),
            icon: Icon(
              visible
                  ? Icons.visibility_off_outlined
                  : Icons.visibility_outlined,
              size: 21,
              color: green,
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_registering && !_busy,
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop && _registering && !_busy) _switch();
    },
    child: Scaffold(
      backgroundColor: green,
      body: SafeArea(
        bottom: false,
        child: LayoutBuilder(
          builder: (context, constraints) => SingleChildScrollView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            child: Center(
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  maxWidth: 560,
                  minHeight: constraints.maxHeight,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(24, 18, 24, 32),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              if (_registering)
                                IconButton(
                                  onPressed: _busy ? null : _switch,
                                  tooltip: 'Về đăng nhập',
                                  style: IconButton.styleFrom(
                                    foregroundColor: Colors.white,
                                  ),
                                  icon: const Icon(Icons.arrow_back_rounded),
                                )
                              else
                                Container(
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color: Colors.white.withValues(alpha: .1),
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: const Icon(
                                    Icons.spa_outlined,
                                    size: 24,
                                    color: Colors.white,
                                  ),
                                ),
                              const SizedBox(width: 12),
                              const Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'NHAI’s Green',
                                      style: TextStyle(
                                        fontSize: 23,
                                        fontWeight: FontWeight.w700,
                                        color: Colors.white,
                                        letterSpacing: -.5,
                                      ),
                                    ),
                                    SizedBox(height: 3),
                                    Text(
                                      'CỔNG HẬU MÃI & BẢO HÀNH',
                                      style: TextStyle(
                                        fontSize: 9,
                                        color: Color(0xffd4e1cf),
                                        letterSpacing: .6,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 28),
                          Text(
                            _registering
                                ? 'Một tài khoản.\nTrọn vẹn an tâm.'
                                : 'Chào mừng trở lại.\nTiếp nối sắc xanh.',
                            style: const TextStyle(
                              fontSize: 29,
                              height: 1.35,
                              fontWeight: FontWeight.w600,
                              color: Colors.white,
                              letterSpacing: -.5,
                            ),
                          ),
                          const SizedBox(height: 12),
                          const Text(
                            'Đồng hành cùng cây xanh,\nan tâm sau mỗi lần mua và thuê.',
                            style: TextStyle(
                              fontSize: 13,
                              height: 1.6,
                              color: Color(0xffd4e1cf),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: EdgeInsets.fromLTRB(
                        24,
                        30,
                        24,
                        20 + MediaQuery.paddingOf(context).bottom,
                      ),
                      decoration: const BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.vertical(
                          top: Radius.circular(28),
                        ),
                      ),
                      child: AutofillGroup(
                        child: Form(
                          key: _form,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                _registering
                                    ? 'BẮT ĐẦU CÙNG NHAI’S GREEN'
                                    : 'KHÔNG GIAN XANH CỦA BẠN',
                                style: const TextStyle(
                                  fontSize: 9,
                                  color: green,
                                  fontWeight: FontWeight.w600,
                                  letterSpacing: .7,
                                ),
                              ),
                              const SizedBox(height: 10),
                              Text(
                                _registering
                                    ? 'Tạo tài khoản mới'
                                    : 'Đăng nhập',
                                style: const TextStyle(
                                  fontSize: 26,
                                  fontWeight: FontWeight.w600,
                                  letterSpacing: -.5,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                _registering
                                    ? 'Đăng ký để gửi và theo dõi yêu cầu hỗ trợ.'
                                    : 'Theo dõi yêu cầu, lịch chăm sóc và bảo hành.',
                                style: const TextStyle(
                                  fontSize: 13,
                                  color: muted,
                                  height: 1.6,
                                ),
                              ),
                              const SizedBox(height: 26),
                              if (_notice != null) _message(_notice!, false),
                              if (_registering)
                                _field(
                                  label: 'Họ và tên',
                                  child: TextFormField(
                                    controller: _name,
                                    enabled: !_busy,
                                    autofillHints: const [AutofillHints.name],
                                    textCapitalization:
                                        TextCapitalization.words,
                                    textInputAction: TextInputAction.next,
                                    validator: (value) =>
                                        value == null || value.trim().isEmpty
                                        ? 'Vui lòng nhập họ và tên.'
                                        : value.trim().length > 100
                                        ? 'Họ tên không quá 100 ký tự.'
                                        : null,
                                    decoration: const InputDecoration(
                                      hintText: 'Nhập họ và tên',
                                    ),
                                  ),
                                ),
                              _field(
                                label: 'Tên đăng nhập',
                                child: TextFormField(
                                  controller: _username,
                                  enabled: !_busy,
                                  autocorrect: false,
                                  enableSuggestions: false,
                                  autofillHints: [
                                    _registering
                                        ? AutofillHints.newUsername
                                        : AutofillHints.username,
                                  ],
                                  textInputAction: TextInputAction.next,
                                  validator: (value) =>
                                      value == null || value.trim().isEmpty
                                      ? 'Vui lòng nhập tên đăng nhập.'
                                      : _registering &&
                                            !RegExp(
                                              r'^[a-zA-Z0-9_]{3,50}$',
                                            ).hasMatch(value.trim())
                                      ? 'Dùng 3–50 ký tự: chữ không dấu, số hoặc _.'
                                      : null,
                                  decoration: const InputDecoration(
                                    hintText: 'Nhập tên đăng nhập',
                                  ),
                                ),
                              ),
                              if (_registering)
                                _field(
                                  label: 'Email',
                                  child: TextFormField(
                                    controller: _email,
                                    enabled: !_busy,
                                    keyboardType: TextInputType.emailAddress,
                                    autofillHints: const [AutofillHints.email],
                                    textInputAction: TextInputAction.next,
                                    validator: (value) =>
                                        value == null ||
                                            value.trim().length > 150 ||
                                            !RegExp(
                                              r'^[^\s@]+@[^\s@]+\.[^\s@]+$',
                                            ).hasMatch(value.trim())
                                        ? 'Vui lòng nhập email hợp lệ.'
                                        : null,
                                    decoration: const InputDecoration(
                                      hintText: 'ban@email.com',
                                    ),
                                  ),
                                ),
                              if (_registering)
                                _field(
                                  label: 'Số điện thoại',
                                  optional: true,
                                  child: TextFormField(
                                    controller: _phone,
                                    enabled: !_busy,
                                    keyboardType: TextInputType.phone,
                                    autofillHints: const [
                                      AutofillHints.telephoneNumber,
                                    ],
                                    textInputAction: TextInputAction.next,
                                    validator: (value) =>
                                        value != null &&
                                            value.trim().isNotEmpty &&
                                            !RegExp(
                                              r'^\d{9,15}$',
                                            ).hasMatch(value.trim())
                                        ? 'Số điện thoại gồm 9–15 chữ số.'
                                        : null,
                                    decoration: const InputDecoration(
                                      hintText: 'Nhập số điện thoại',
                                    ),
                                  ),
                                ),
                              _passwordField(),
                              if (_registering)
                                _passwordField(confirmation: true),
                              if (_error != null) _message(_error!, true),
                              FilledButton(
                                onPressed: _busy ? null : _submit,
                                child: _busy
                                    ? const SizedBox(
                                        width: 22,
                                        height: 22,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: Colors.white,
                                        ),
                                      )
                                    : Text(
                                        _registering ? 'Đăng ký' : 'Đăng nhập',
                                      ),
                              ),
                              const SizedBox(height: 16),
                              const Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    Icons.lock_outline_rounded,
                                    size: 13,
                                    color: muted,
                                  ),
                                  SizedBox(width: 5),
                                  Flexible(
                                    child: Text(
                                      'Thông tin của bạn được bảo mật',
                                      style: TextStyle(
                                        color: muted,
                                        fontSize: 11,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 16),
                              Wrap(
                                alignment: WrapAlignment.center,
                                crossAxisAlignment: WrapCrossAlignment.center,
                                children: [
                                  Text(
                                    _registering
                                        ? 'Đã có tài khoản?'
                                        : 'Chưa có tài khoản?',
                                    style: const TextStyle(
                                      fontSize: 13,
                                      color: muted,
                                    ),
                                  ),
                                  TextButton(
                                    onPressed: _busy ? null : _switch,
                                    child: Text(
                                      _registering
                                          ? 'Đăng nhập'
                                          : 'Đăng ký ngay',
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 14),
                              const Divider(color: Color(0xffedf1e9)),
                              const SizedBox(height: 14),
                              const Text(
                                'CHĂM CÂY XANH · GIỮ TRỌN AN TÂM',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 9,
                                  letterSpacing: .8,
                                  color: muted,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
  Widget _message(String text, bool error) => Padding(
    padding: const EdgeInsets.only(bottom: 18),
    child: Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(13),
        decoration: BoxDecoration(
          color: error ? const Color(0xfffff1ef) : const Color(0xffedf5e9),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Text(
          text,
          style: TextStyle(
            color: error ? const Color(0xffb13e35) : green,
            fontSize: 13,
            height: 1.5,
          ),
        ),
      ),
    ),
  );
}
