import 'dart:async';

import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/session/session_controller.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_overlays.dart';
import 'auth_controller.dart';
import 'auth_page.dart';

/// The server's minimum.
const _minPassword = 6;

AppTextField _newPasswordField(TextEditingController controller, {required bool short}) =>
    AppTextField(
      label: 'auth.newPassword'.tr,
      controller: controller,
      obscure: true,
      forceLtr: true,
      autofillHints: const [AutofillHints.newPassword],
      help: 'auth.passwordHelp'.trParams({'count': formatCount(_minPassword)}),
      error: short ? 'auth.passwordHelp'.trParams({'count': formatCount(_minPassword)}) : null,
    );

/// Asks for the email, then for the code and a new password.
class ForgotPasswordView extends StatefulWidget {
  const ForgotPasswordView({required this.email, super.key});

  final String email;

  @override
  State<ForgotPasswordView> createState() => _ForgotPasswordViewState();
}

class _ForgotPasswordViewState extends State<ForgotPasswordView> {
  final AuthController _auth = Get.find();
  late final TextEditingController _email = TextEditingController(text: widget.email);
  final TextEditingController _code = TextEditingController();
  final TextEditingController _password = TextEditingController();
  bool _sent = false;
  bool _checked = false;

  @override
  void dispose() {
    _email.dispose();
    _code.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() => _checked = true);
    if (_email.text.trim().isEmpty) return;
    final sent = await _auth.sendResetCode(_email.text.trim());
    if (!sent || !mounted) return;
    setState(() {
      _sent = true;
      _checked = false;
    });
  }

  Future<void> _reset() async {
    setState(() => _checked = true);
    final code = latinDigits(_code.text).trim();
    if (code.isEmpty || _password.text.length < _minPassword) return;
    if (!await _auth.resetPassword(_email.text.trim(), code, _password.text)) {
      return;
    }
    showToast('auth.passwordChanged'.tr);
    unawaited(Get.offAllNamed<void>(Routes.signIn));
  }

  @override
  Widget build(BuildContext context) => AuthPage(
    title: 'auth.forgotTitle'.tr,
    text: _sent
        ? 'auth.codeText'.trParams({'email': ltr(_email.text.trim())})
        : 'auth.forgotText'.tr,
    fields: _sent
        ? [
            AppTextField(
              label: 'auth.code'.tr,
              controller: _code,
              forceLtr: true,
              keyboardType: TextInputType.number,
              autofillHints: const [AutofillHints.oneTimeCode],
              error: _checked && _code.text.trim().isEmpty ? 'form.required'.tr : null,
            ),
            _newPasswordField(_password, short: _checked && _password.text.length < _minPassword),
          ]
        : [
            AppTextField(
              label: 'field.email'.tr,
              controller: _email,
              forceLtr: true,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const [AutofillHints.email],
              error: _checked && _email.text.trim().isEmpty ? 'form.required'.tr : null,
              onSubmitted: _send,
            ),
          ],
    action: _sent ? 'auth.savePassword'.tr : 'auth.sendCode'.tr,
    onSubmit: _sent ? _reset : _send,
    below: [
      if (_sent)
        AppButton(label: 'auth.resend'.tr, variant: AppButtonVariant.ghost, onPressed: _send),
    ],
  );
}

class ChangePasswordView extends StatefulWidget {
  const ChangePasswordView({required this.required, super.key});

  /// Set when the server will not let the person in until they choose a new password.
  final bool required;

  @override
  State<ChangePasswordView> createState() => _ChangePasswordViewState();
}

class _ChangePasswordViewState extends State<ChangePasswordView> {
  final AuthController _auth = Get.find();
  final TextEditingController _current = TextEditingController();
  final TextEditingController _next = TextEditingController();
  bool _checked = false;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _checked = true);
    if (_current.text.isEmpty || _next.text.length < _minPassword) return;
    if (!await _auth.changePassword(_current.text, _next.text)) return;
    showToast('auth.passwordChanged'.tr);
    unawaited(Get.offAllNamed<void>(Routes.signIn));
  }

  Future<void> _leave() async {
    await SessionController.to.signOut();
    unawaited(Get.offAllNamed<void>(Routes.signIn));
  }

  @override
  Widget build(BuildContext context) => AuthPage(
    title: 'auth.changeTitle'.tr,
    text: widget.required ? 'auth.changeRequired'.tr : 'auth.changeText'.tr,
    fields: [
      AppTextField(
        label: 'auth.currentPassword'.tr,
        controller: _current,
        obscure: true,
        forceLtr: true,
        autofillHints: const [AutofillHints.password],
        error: _checked && _current.text.isEmpty ? 'form.required'.tr : null,
      ),
      _newPasswordField(_next, short: _checked && _next.text.length < _minPassword),
    ],
    action: 'auth.savePassword'.tr,
    onSubmit: _submit,
    below: [
      if (widget.required)
        AppButton(label: 'more.signOut'.tr, variant: AppButtonVariant.ghost, onPressed: _leave),
    ],
  );
}
