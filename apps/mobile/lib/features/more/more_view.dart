import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/contact_actions.dart';
import '../../core/utils/format.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import '../attendance/attendance_outbox.dart';
import 'records.dart';
import 'sign_out.dart';

class MoreView extends StatelessWidget {
  const MoreView({super.key});

  Future<void> _signOut() async {
    final waiting = Get.find<AttendanceOutbox>().mine.length;
    await confirmSignOut(
      text: waiting == 0
          ? 'more.signOutText'.tr
          : 'more.signOutUnsent'.trParams({'count': formatCount(waiting)}),
    );
  }

  @override
  Widget build(BuildContext context) {
    final session = SessionController.to;
    return Obx(() {
      final access = session.access.value;
      final user = session.user.value;
      final web = session.workspace.value;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AppHeader(root: true, title: 'more.title'.tr),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.only(bottom: AppSpace.xl),
              children: [
                if (user != null)
                  AppListRow(
                    leading: AppAvatar(user.name, size: 52),
                    title: user.name,
                    strong: true,
                    detail: [
                      roleLabel(user.role),
                      session.branding.value.name,
                    ].where((part) => part.isNotEmpty).join(' · '),
                  ),
                if (access.canRead(AppModule.tasks))
                  AppMenuRow(
                    LucideIcons.listTodo,
                    'tasks.title'.tr,
                    () => Get.toNamed<void>(Routes.tasks),
                  ),
                for (final kind in RecordKind.values)
                  if (access.canRead(kind.module))
                    AppMenuRow(
                      kind.icon,
                      kind.titleKey.tr,
                      () => Get.toNamed<void>(Routes.records, arguments: kind),
                    ),
                AppMenuRow(
                  LucideIcons.settings,
                  'settings.title'.tr,
                  () => Get.toNamed<void>(Routes.settings),
                ),
                if (web != null)
                  AppMenuRow(
                    LucideIcons.externalLink,
                    'more.openWeb'.tr,
                    () => ContactActions.web(web),
                  ),
                AppMenuRow(LucideIcons.logOut, 'more.signOut'.tr, _signOut),
              ],
            ),
          ),
        ],
      );
    });
  }
}
