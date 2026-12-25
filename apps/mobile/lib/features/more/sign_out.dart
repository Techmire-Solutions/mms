import 'dart:async';

import 'package:get/get.dart';

import '../../app/routes.dart';
import '../../core/session/session_controller.dart';
import '../../core/widgets/app_overlays.dart';

Future<void> confirmSignOut({required String text}) async {
  final confirmed = await confirmAction(
    title: 'more.signOutTitle'.tr,
    text: text,
    action: 'more.signOut'.tr,
    destructive: true,
  );
  if (!confirmed) return;
  await SessionController.to.signOut();
  unawaited(Get.offAllNamed<void>(Routes.signIn));
}
