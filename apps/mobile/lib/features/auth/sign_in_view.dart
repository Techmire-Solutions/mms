import 'package:flutter/services.dart';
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

class SignInView extends StatefulWidget {
  const SignInView({super.key});

  @override
  State<SignInView> createState() => _SignInViewState();
}

class _SignInViewState extends State<SignInView> {
  final AuthController _auth = Get.find();
  final TextEditingController _email = TextEditingController();
  final TextEditingController _password = TextEditingController();
  bool _checked = false;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  void _submit() {
    setState(() => _checked = true);
    if (_email.text.trim().isEmpty || _password.text.isEmpty) return;
    TextInput.finishAutofillContext();
    _auth.signIn(_email.text.trim(), _password.text);
  }

  String? _missing(String value) => _checked && value.trim().isEmpty ? 'form.required'.tr : null;

  @override
  Widget build(BuildContext context) {
    final session = SessionController.to;
    final host = session.workspace.value?.host ?? '';
    final name = session.branding.value.name;
    return AuthPage(
      title: name.isEmpty ? 'auth.signIn'.tr : name,
      text: 'auth.signInText'.trParams({'host': ltr(host)}),
      fields: [
        AppTextField(
          label: 'field.email'.tr,
          controller: _email,
          forceLtr: true,
          keyboardType: TextInputType.emailAddress,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.username, AutofillHints.email],
          error: _missing(_email.text),
        ),
        AppTextField(
          label: 'auth.password'.tr,
          controller: _password,
          obscure: true,
          forceLtr: true,
          textInputAction: TextInputAction.done,
          autofillHints: const [AutofillHints.password],
          error: _missing(_password.text),
          onSubmitted: _submit,
        ),
      ],
      action: 'auth.signIn'.tr,
      onSubmit: _submit,
      below: [
        AppButton(
          label: 'auth.forgot'.tr,
          variant: AppButtonVariant.ghost,
          onPressed: () => Get.toNamed<void>(Routes.forgotPassword, arguments: _email.text.trim()),
        ),
        AppButton(
          label: 'auth.otherMadrasa'.tr,
          variant: AppButtonVariant.ghost,
          onPressed: () => Get.offAllNamed<void>(Routes.connect),
        ),
      ],
    );
  }
}

typedef CodeRequest = ({String challengeId, String email});

class CodeView extends StatefulWidget {
  const CodeView({required this.request, super.key});

  final CodeRequest request;

  @override
  State<CodeView> createState() => _CodeViewState();
}

class _CodeViewState extends State<CodeView> {
  final AuthController _auth = Get.find();
  final TextEditingController _code = TextEditingController();
  bool _short = false;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  void _submit() {
    final code = latinDigits(_code.text).trim();
    setState(() => _short = code.length != 6);
    if (code.length == 6) _auth.verifyCode(widget.request.challengeId, code);
  }

  Future<void> _resend() async {
    if (await _auth.resendCode(widget.request.challengeId)) {
      showToast('auth.codeSent'.tr);
    }
  }

  @override
  Widget build(BuildContext context) => AuthPage(
    title: 'auth.codeTitle'.tr,
    text: 'auth.codeText'.trParams({'email': ltr(widget.request.email)}),
    fields: [
      AppTextField(
        label: 'auth.code'.tr,
        controller: _code,
        autofocus: true,
        forceLtr: true,
        maxLength: 6,
        keyboardType: TextInputType.number,
        autofillHints: const [AutofillHints.oneTimeCode],
        error: _short ? 'auth.codeShort'.tr : null,
        onSubmitted: _submit,
      ),
    ],
    action: 'action.continue'.tr,
    onSubmit: _submit,
    below: [
      AppButton(label: 'auth.resend'.tr, variant: AppButtonVariant.ghost, onPressed: _resend),
    ],
  );
}
