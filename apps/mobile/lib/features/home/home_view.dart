import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import '../../core/widgets/attendance_strip.dart';
import '../attendance/attendance_models.dart';
import '../attendance/outbox_notice.dart';
import '../notifications/notifications.dart';
import '../shell/shell_view.dart';
import 'home_controller.dart';

class HomeView extends GetView<HomeController> {
  const HomeView({super.key});

  static const _classRows = 5;

  @override
  Widget build(BuildContext context) => Obx(() {
    final error = controller.error.value;
    final empty = controller.classes.isEmpty && controller.totals.value == null;
    return RefreshIndicator(
      onRefresh: () => Future.wait([controller.load(), Get.find<NotificationsController>().load()]),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: AppSpace.xl),
        children: [
          const _Greeting(),
          const OutboxNotice(),
          if (error != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpace.page, 0, AppSpace.page, AppSpace.md),
              child: AppNotice(
                icon: LucideIcons.triangleAlert,
                title: 'home.partFailed'.tr,
                text: errorText(error),
              ),
            ),
          if (empty && controller.loading.value) const _HomeSkeleton(),
          if (controller.classes.isNotEmpty) _AttendanceCard(controller),
          if (controller.totals.value != null) _MoneyTiles(controller),
          if (empty && !controller.loading.value && error == null)
            Padding(
              padding: const EdgeInsets.only(top: AppSpace.xl),
              child: AppMessage(
                icon: LucideIcons.house,
                title: 'home.empty'.tr,
                text: 'home.emptyHint'.tr,
              ),
            ),
          if (controller.classes.isNotEmpty) ...[
            AppSectionTitle('home.classes'.tr),
            for (final item in controller.classes.take(_classRows)) _ClassRow(item),
            if (controller.classes.length > _classRows)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
                child: AppButton(
                  label: 'home.allClasses'.trParams({
                    'count': formatCount(controller.classes.length),
                  }),
                  variant: AppButtonVariant.ghost,
                  onPressed: () => Get.find<ShellController>().open(ShellTab.attendance),
                ),
              ),
          ],
        ],
      ),
    );
  });
}

class _Greeting extends StatelessWidget {
  const _Greeting();

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsetsDirectional.fromSTEB(
      AppSpace.page,
      AppSpace.sm,
      AppSpace.sm,
      AppSpace.md,
    ),
    child: Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(formatLongDay(DateTime.now()), style: context.detailStyle),
              Semantics(
                header: true,
                child: Text(
                  'home.greeting'.trParams({
                    'name': SessionController.to.user.value?.firstName ?? '',
                  }),
                  style: context.textStyle(AppText.page, weight: FontWeight.w600),
                ),
              ),
            ],
          ),
        ),
        Obx(() {
          final unread = Get.find<NotificationsController>().unread;
          return AppIconButton(
            icon: LucideIcons.bell,
            badge: unread > 0,
            label: unread > 0
                ? 'notifications.unreadCount'.trParams({'count': formatCount(unread)})
                : 'notifications.title'.tr,
            onPressed: () => Get.toNamed<void>(Routes.notifications),
          );
        }),
      ],
    ),
  );
}

class _AttendanceCard extends StatelessWidget {
  const _AttendanceCard(this.controller);

  final HomeController controller;

  @override
  Widget build(BuildContext context) {
    final marked = controller.marked;
    final present = controller.present;
    final parts = <StripPart>[
      (count: present, label: 'attendance.present'.tr, tone: AppTone.success),
      (count: marked - present, label: 'attendance.notPresent'.tr, tone: AppTone.danger),
      (count: controller.unmarked, label: 'attendance.unmarked'.tr, tone: AppTone.neutral),
    ];
    final left = controller.classesToMark;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
      child: AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: AppSpace.md,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    'home.attendanceToday'.tr,
                    style: context.textStyle(AppText.row, weight: FontWeight.w600),
                  ),
                ),
                if (marked > 0)
                  Text(
                    ltr('${formatCount((present * 100 / marked).round())}%'),
                    style: context.textStyle(AppText.page, weight: FontWeight.w600),
                  ),
              ],
            ),
            AttendanceStrip(parts: parts),
            AttendanceLegend(parts: parts),
            if (left > 0)
              AppButton(
                label: 'home.markAttendance'.trParams({'count': formatCount(left)}),
                onPressed: () => Get.find<ShellController>().open(ShellTab.attendance),
              ),
          ],
        ),
      ),
    );
  }
}

class _MoneyTiles extends StatelessWidget {
  const _MoneyTiles(this.controller);

  final HomeController controller;

  @override
  Widget build(BuildContext context) {
    final totals = controller.totals.value!;
    final currency = controller.currency.value;
    void openFees() => Get.find<ShellController>().open(ShellTab.fees);
    return Padding(
      padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.md, AppSpace.page, 0),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: AppSpace.md,
          children: [
            Expanded(
              child: _MoneyTile(
                'home.collected'.tr,
                formatMoney(totals.collectedThisMonth, currency),
                openFees,
              ),
            ),
            Expanded(
              child: _MoneyTile(
                'fees.outstanding'.tr,
                formatMoney(totals.outstanding, currency),
                openFees,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MoneyTile extends StatelessWidget {
  const _MoneyTile(this.label, this.value, this.onTap);

  final String label;
  final String value;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => AppCard(
    onTap: onTap,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: AppSpace.xs,
      children: [
        Text(label, style: context.detailStyle),
        Text(value, style: context.textStyle(AppText.title, weight: FontWeight.w600)),
      ],
    ),
  );
}

class _ClassRow extends StatelessWidget {
  const _ClassRow(this.item);

  final ClassDay item;

  @override
  Widget build(BuildContext context) => AppListRow(
    title: item.info.name,
    detail: [
      'attendance.studentCount'.trParams({'count': formatCount(item.info.enrolled)}),
      if (item.info.room.isNotEmpty) item.info.room,
    ].join(' · '),
    trailing: item.isMarked
        ? AppBadge('attendance.done'.tr, tone: AppTone.success)
        : AppBadge('attendance.toMark'.tr, tone: AppTone.warning),
    onTap: () => Get.toNamed<void>(
      Routes.roster,
      arguments: (info: item.info, date: isoDay(DateTime.now())),
    ),
  );
}

class _HomeSkeleton extends StatelessWidget {
  const _HomeSkeleton();

  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.symmetric(horizontal: AppSpace.page),
    child: Column(
      spacing: AppSpace.md,
      children: [
        AppSkeleton(height: 180, width: double.infinity, radius: AppRadius.lg),
        AppSkeleton(height: 84, width: double.infinity, radius: AppRadius.lg),
      ],
    ),
  );
}
