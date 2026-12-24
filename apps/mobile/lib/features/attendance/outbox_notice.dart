import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import 'attendance_models.dart';
import 'attendance_outbox.dart';
import 'class_list_controller.dart';
import 'roster_controller.dart';

/// Tells the person what is still on the phone, and what the server refused.
class OutboxNotice extends GetView<AttendanceOutbox> {
  const OutboxNotice({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final waiting = controller.mine;
    if (waiting.isEmpty) return const SizedBox.shrink();
    final refused = waiting.where((e) => e.failure != null).firstOrNull;
    return Padding(
      padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.xs, AppSpace.page, AppSpace.sm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: AppSpace.sm,
        children: [
          if (refused == null)
            AppNotice(
              icon: LucideIcons.cloudUpload,
              title: 'attendance.savedOnPhone'.tr,
              text: 'attendance.savedOnPhoneHint'.trParams({'count': formatCount(waiting.length)}),
            )
          else
            AppNotice(
              icon: LucideIcons.triangleAlert,
              tone: AppTone.danger,
              title: 'attendance.refusedTitle'.trParams({'class': refused.className}),
              text: attendanceProblemText(refused.failure!),
            ),
          AppButton(
            label: refused == null ? 'attendance.sendNow'.tr : 'attendance.openClass'.tr,
            variant: AppButtonVariant.outline,
            busy: controller.sending.value,
            onPressed: () => refused == null ? _send() : _open(refused),
          ),
        ],
      ),
    );
  });

  Future<void> _send() async {
    await controller.flush();
    if (Get.isRegistered<ClassListController>()) {
      await Get.find<ClassListController>().load();
    }
  }

  void _open(PendingRoster entry) => Get.toNamed<void>(
    Routes.roster,
    arguments: (
      info: ClassInfo(id: entry.classId, name: entry.className, sessionName: ''),
      date: entry.date,
    ),
  );
}
