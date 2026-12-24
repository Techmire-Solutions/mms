import 'dart:async';

import 'package:get/get.dart';

import '../../app/routes.dart';
import '../../core/network/api_exception.dart';
import '../../core/session/session_controller.dart';
import '../../core/session/session_models.dart';
import '../../core/widgets/app_states.dart';

/// The steps around signing in. Each one runs alone, and a failure becomes one sentence
/// on the form.
class AuthController extends GetxController {
  AuthController(this._session);

  final SessionController _session;

  final RxBool busy = false.obs;
  final RxnString failure = RxnString();

  Future<bool> _run(Future<void> Function() step, {String? wrongKey}) async {
    if (busy.value) return false;
    busy.value = true;
    failure.value = null;
    try {
      await step();
      return true;
    } on Exception catch (e) {
      final wrong = e is ApiException && _wrongInput.contains(e.type);
      failure.value = wrong && wrongKey != null ? wrongKey.tr : errorText(e);
      return false;
    } finally {
      busy.value = false;
    }
  }

  static const _wrongInput = {
    'invalid_credentials',
    'invalid_current_password',
    'challenge_not_found',
  };

  Future<void> connect(Uri origin) async {
    if (busy.value) return;
    busy.value = true;
    failure.value = null;
    try {
      await _session.connect(origin);
      unawaited(Get.offAllNamed<void>(Routes.signIn));
    } on ApiException {
      failure.value = 'auth.workspaceMissing'.tr;
    } on Exception {
      // Offline and a mistyped address look the same from here, so the text covers both.
      failure.value = 'auth.workspaceUnreachable'.tr;
    } finally {
      busy.value = false;
    }
  }

  Future<void> signIn(String email, String password) async {
    SignInStep? next;
    final done = await _run(
      () async => next = await _session.signIn(email, password),
      wrongKey: 'auth.wrongPassword',
    );
    if (done && next != null) await _continue(next!, email);
  }

  Future<void> verifyCode(String challengeId, String code) async {
    SignInStep? next;
    final done = await _run(
      () async => next = await _session.verifyCode(challengeId, code),
      wrongKey: 'auth.wrongCode',
    );
    if (done && next != null) await _continue(next!, '');
  }

  Future<void> _continue(SignInStep step, String email) async {
    switch (step) {
      case NeedsCode(:final challengeId):
        await Get.toNamed<void>(Routes.code, arguments: (challengeId: challengeId, email: email));
      case SignedIn(mustChangePassword: true):
        unawaited(Get.offAllNamed<void>(Routes.changePassword, arguments: true));
      case SignedIn():
        unawaited(Get.offAllNamed<void>(Routes.shell));
    }
  }

  Future<bool> resendCode(String challengeId) =>
      _run(() => _session.api.post('/api/auth/2fa/resend', {'challengeId': challengeId}));

  Future<bool> sendResetCode(String email) =>
      _run(() => _session.api.post('/api/auth/forgot-password', {'email': email}));

  Future<bool> resetPassword(String email, String code, String password) => _run(
    () => _session.api.post('/api/auth/forgot-password/reset', {
      'email': email,
      'code': code,
      'password': password,
    }),
    wrongKey: 'auth.wrongCode',
  );

  /// The server ends every session after this, so the person signs in again.
  Future<bool> changePassword(String current, String next) => _run(() async {
    await _session.api.post('/api/auth/change-password', {
      'currentPassword': current,
      'newPassword': next,
    });
    await _session.forgetUser();
  }, wrongKey: 'auth.wrongCurrent');
}
