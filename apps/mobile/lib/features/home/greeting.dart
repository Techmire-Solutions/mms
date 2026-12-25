import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../notifications/notifications.dart';

/// Date, name and the notification bell on top of the first tab.
class HomeGreeting extends StatelessWidget {
  const HomeGreeting({super.key});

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
