import 'dart:async';

import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../features/attendance/attendance_outbox.dart';
import '../features/attendance/class_list_controller.dart';
import '../features/notifications/notifications.dart';
import 'app_root.dart';

/// The staff app.
class MmsApp extends StatelessWidget {
  const MmsApp({super.key});

  @override
  Widget build(BuildContext context) => const AppRoot(title: 'MMS', catchUp: _catchUp);

  static Future<void> _catchUp() async {
    unawaited(refreshNotifications());
    final outbox = Get.find<AttendanceOutbox>();
    final before = outbox.mine.length;
    await outbox.flush();
    if (outbox.mine.length < before && Get.isRegistered<ClassListController>()) {
      await Get.find<ClassListController>().load();
    }
  }
}
