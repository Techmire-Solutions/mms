import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_leave_guard.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import '../../core/widgets/attendance_strip.dart';
import 'attendance_models.dart';
import 'reason_sheet.dart';
import 'roster_controller.dart';
import 'roster_row.dart';

class RosterView extends GetView<RosterController> {
  const RosterView({super.key});

  @override
  Widget build(BuildContext context) => Obx(
    () => AppLeaveGuard(
      edited: () => controller.edited.value,
      child: AppPage(
        title: controller.target.info.name,
        subtitle: formatDayText(controller.target.date, pattern: 'EEEE, d MMMM'),
        footer: _footer(),
        child: _body(context),
      ),
    ),
  );

  Widget? _footer() {
    if (controller.entries.isEmpty || !controller.canWrite) return null;
    final busy = controller.saving.value;
    return Row(
      spacing: 10,
      children: [
        if (!controller.locked.value)
          AppButton(
            label: 'attendance.saveDraft'.tr,
            variant: AppButtonVariant.outline,
            expand: false,
            onPressed: busy ? null : () => _save(submit: false),
          ),
        Expanded(
          child: AppButton(
            label: controller.locked.value ? 'attendance.saveChanges'.tr : 'attendance.submit'.tr,
            busy: busy,
            onPressed: controller.locked.value && !controller.dirty.value
                ? null
                : () => _save(submit: !controller.locked.value),
          ),
        ),
      ],
    );
  }

  Widget _body(BuildContext context) {
    final error = controller.error.value;
    if (error != null) return AppErrorState(error, onRetry: controller.load);
    if (controller.loading.value) return const AppLoadingRows();
    if (controller.entries.isEmpty) {
      return AppMessage(
        icon: LucideIcons.users,
        title: 'attendance.noStudents'.tr,
        text: 'attendance.noStudentsHint'.tr,
      );
    }
    final counts = controller.counts;
    final parts = attendanceParts(
      present: counts.present,
      late: counts.late,
      absent: counts.absent,
      excused: counts.excused,
    );
    final refusal = controller.refusal.value;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.fromLTRB(
            AppSpace.page,
            AppSpace.xs,
            AppSpace.page,
            AppSpace.md,
          ),
          decoration: BoxDecoration(
            border: Border(bottom: BorderSide(color: context.colors.border)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: AppSpace.md,
            children: [
              if (refusal != null)
                AppNotice(
                  icon: LucideIcons.triangleAlert,
                  tone: AppTone.danger,
                  title: 'attendance.notSaved'.tr,
                  text: attendanceProblemText(refusal),
                )
              else if (controller.locked.value)
                AppNotice(
                  icon: LucideIcons.lock,
                  tone: AppTone.info,
                  title: 'attendance.submitted'.tr,
                  text: 'attendance.submittedHint'.tr,
                ),
              AttendanceStrip(parts: parts),
              AttendanceLegend(parts: parts),
            ],
          ),
        ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.only(bottom: AppSpace.lg),
            itemCount: controller.entries.length,
            itemBuilder: (context, index) => RosterRow(
              entry: controller.entries[index],
              enabled: controller.canWrite,
              onStatus: controller.setStatus,
              onMore: _more,
            ),
          ),
        ),
      ],
    );
  }

  Future<void> _more(RosterEntry entry) async {
    final updated = await showAppSheet<RosterEntry>(
      title: entry.name,
      builder: (_) => RosterDetailForm(entry: entry),
    );
    if (updated != null) controller.updateEntry(updated);
  }

  Future<void> _save({required bool submit, String? reason}) async {
    final outcome = await controller.save(submit: submit, overrideReason: reason);
    switch (outcome) {
      case SaveOutcome.sent:
        showToast(submit ? 'attendance.sentToast'.tr : 'attendance.savedToast'.tr);
        Get.back<void>();
      case SaveOutcome.queued:
        showToast('attendance.savedOnPhone'.tr);
        Get.back<void>();
      case SaveOutcome.needsReason:
        final typed = await askReason(
          title: 'attendance.reasonTitle'.tr,
          text: 'attendance.reasonText'.tr,
        );
        if (typed != null) await _save(submit: submit, reason: typed);
      case SaveOutcome.conflict:
        final reload = await confirmAction(
          title: 'attendance.conflictTitle'.tr,
          text: 'attendance.conflictText'.tr,
          action: 'attendance.conflictReload'.tr,
        );
        if (reload) await controller.load();
      case SaveOutcome.refused:
        break;
    }
  }
}
