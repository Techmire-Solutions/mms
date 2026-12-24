import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import '../../core/widgets/attendance_strip.dart';
import 'attendance_models.dart';
import 'attendance_outbox.dart';
import 'class_list_controller.dart';
import 'outbox_notice.dart';

class ClassListView extends GetView<ClassListController> {
  const ClassListView({super.key});

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      AppHeader(
        root: true,
        title: 'attendance.title'.tr,
        actions: [
          AppIconButton(
            icon: LucideIcons.calendar,
            label: 'attendance.pickDay'.tr,
            onPressed: () async {
              final picked = await pickDay(initial: controller.day.value, last: DateUtilsX.today());
              if (picked != null) controller.selectDay(picked);
            },
          ),
        ],
      ),
      _DayRow(controller),
      const OutboxNotice(),
      Expanded(child: Obx(() => _body(context))),
    ],
  );

  Widget _body(BuildContext context) {
    final error = controller.error.value;
    if (controller.classes.isEmpty) {
      if (controller.loading.value) return const AppLoadingRows(rows: 6);
      if (error != null) return AppErrorState(error, onRetry: controller.load);
      return RefreshIndicator(
        onRefresh: controller.load,
        child: AppMessage(
          icon: LucideIcons.school,
          title: 'attendance.noClasses'.tr,
          text: 'attendance.noClassesHint'.tr,
        ),
      );
    }
    // Reading the queue here moves a class to "done" as soon as it is saved on the phone.
    final toMark = Get.find<AttendanceOutbox>().mine.isEmpty
        ? controller.classes.where((c) => !c.isMarked).toList()
        : controller.toMark;
    final done = controller.done;
    return RefreshIndicator(
      onRefresh: controller.load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: AppSpace.xl),
        children: [
          if (toMark.isNotEmpty) AppSectionTitle('attendance.toMark'.tr),
          for (final item in toMark) _ToMarkRow(item, onTap: () => _open(item)),
          if (done.isNotEmpty) AppSectionTitle('attendance.done'.tr),
          for (final item in done)
            _DoneRow(item, waiting: controller.isWaiting(item), onTap: () => _open(item)),
        ],
      ),
    );
  }

  void _open(ClassDay item) =>
      Get.toNamed<void>(Routes.roster, arguments: (info: item.info, date: controller.date));
}

class _DayRow extends StatelessWidget {
  const _DayRow(this.controller);

  final ClassListController controller;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(AppSpace.page, 0, AppSpace.page, AppSpace.sm),
    child: Obx(
      () => Row(
        spacing: 6,
        children: [
          for (final day in controller.week)
            Expanded(
              child: _DayButton(
                day: day,
                selected: day == controller.day.value,
                onTap: () => controller.selectDay(day),
              ),
            ),
        ],
      ),
    ),
  );
}

class _DayButton extends StatelessWidget {
  const _DayButton({required this.day, required this.selected, required this.onTap});

  final DateTime day;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final text = selected ? colors.primaryForeground : colors.foreground;
    return Semantics(
      button: true,
      selected: selected,
      label: formatLongDay(day),
      excludeSemantics: true,
      child: Material(
        color: selected ? colors.primary : colors.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
          side: BorderSide(color: selected ? colors.primary : colors.border),
        ),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(AppRadius.md),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: AppSpace.sm),
            child: Column(
              children: [
                Text(
                  formatDay(day, pattern: 'EEE'),
                  maxLines: 1,
                  style: context.textStyle(AppText.detail, color: text),
                ),
                Text(
                  formatDay(day, pattern: 'd'),
                  style: context.textStyle(AppText.title, weight: FontWeight.w600, color: text),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

String _classDetail(ClassInfo info) => [
  'attendance.studentCount'.trParams({'count': formatCount(info.enrolled)}),
  if (info.teacher.isNotEmpty) info.teacher,
].join(' · ');

class _ToMarkRow extends StatelessWidget {
  const _ToMarkRow(this.item, {required this.onTap});

  final ClassDay item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => AppListRow(
    title: item.info.name,
    strong: true,
    detail: _classDetail(item.info),
    onTap: onTap,
    trailing: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 140),
      child: AppButton(label: 'attendance.mark'.tr, compact: true, expand: false, onPressed: onTap),
    ),
  );
}

class _DoneRow extends StatelessWidget {
  const _DoneRow(this.item, {required this.waiting, required this.onTap});

  final ClassDay item;
  final bool waiting;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final missing = item.info.enrolled - item.marked;
    return AppListRow(
      title: item.info.name,
      strong: true,
      onTap: onTap,
      chevron: true,
      trailing: waiting ? AppBadge('attendance.notSent'.tr, tone: AppTone.warning) : null,
      below: waiting && !item.isMarked
          ? null
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 6,
              children: [
                AttendanceStrip(
                  height: 6,
                  parts: [
                    (count: item.present, label: 'attendance.present'.tr, tone: AppTone.success),
                    (
                      count: item.marked - item.present,
                      label: 'attendance.notPresent'.tr,
                      tone: AppTone.danger,
                    ),
                    if (missing > 0)
                      (count: missing, label: 'attendance.unmarked'.tr, tone: AppTone.neutral),
                  ],
                ),
                Text(
                  'attendance.presentOf'.trParams({
                    'present': formatCount(item.present),
                    'total': formatCount(item.marked),
                  }),
                  style: context.detailStyle,
                ),
              ],
            ),
    );
  }
}
