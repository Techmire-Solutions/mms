import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import 'notifications.dart';

class NotificationsView extends GetView<NotificationsController> {
  const NotificationsView({super.key});

  @override
  Widget build(BuildContext context) => Obx(
    () => AppPage(
      title: 'notifications.title'.tr,
      actions: [
        if (controller.unread > 0)
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 180),
            child: AppButton(
              label: 'notifications.markAll'.tr,
              variant: AppButtonVariant.ghost,
              compact: true,
              expand: false,
              onPressed: controller.markAllRead,
            ),
          ),
      ],
      child: _body(context),
    ),
  );

  Widget _body(BuildContext context) {
    final error = controller.error.value;
    if (controller.items.isEmpty) {
      if (controller.loading.value) return const AppLoadingRows();
      if (error != null) return AppErrorState(error, onRetry: controller.load);
      return RefreshIndicator(
        onRefresh: controller.load,
        child: AppMessage(
          icon: LucideIcons.bell,
          title: 'notifications.none'.tr,
          text: 'notifications.noneHint'.tr,
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: controller.load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [for (final item in controller.items) _NotificationRow(controller, item)],
      ),
    );
  }
}

class _NotificationRow extends StatelessWidget {
  const _NotificationRow(this.controller, this.item);

  final NotificationsController controller;
  final AppNotification item;

  IconData get _icon => switch (item.kind) {
    'waitlist_seat_offered' => LucideIcons.userPlus,
    'attendance_leave_decided' || 'attendance_chronic_absence' => LucideIcons.calendarCheck,
    'finance_invoices_overdue' => LucideIcons.wallet,
    'task_assigned' || 'task_status_changed' => LucideIcons.listTodo,
    _ => LucideIcons.bell,
  };

  @override
  Widget build(BuildContext context) {
    final key = 'notifications.${item.kind}';
    final title = key.tr;
    final detail = '$key.text';
    final values = {'subject': item.subject, 'context': item.context};
    final known = title != key;
    return AppListRow(
      leading: Icon(_icon, size: 22, color: context.colors.mutedForeground),
      title: known ? title : item.subject,
      strong: !item.read,
      detail: known ? detail.trParams(values) : item.context,
      below: Text(formatDay(item.createdAt, pattern: 'd MMM, h:mm a'), style: context.detailStyle),
      trailing: item.read
          ? null
          : Semantics(
              label: 'notifications.unread'.tr,
              child: Badge(smallSize: 10, backgroundColor: context.colors.primary),
            ),
      onTap: () {
        controller.markRead(item);
        final access = SessionController.to.access.value;
        if (item.kind.startsWith('task_') && access.canRead(AppModule.tasks)) {
          Get.toNamed<void>(Routes.tasks);
        }
      },
    );
  }
}
