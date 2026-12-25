import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/contact_actions.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import '../more/sign_out.dart';
import 'accounting_level.dart';

class AccountsMoreView extends StatelessWidget {
  const AccountsMoreView({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final session = SessionController.to;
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
              _LevelCard(access),
              if (access.seesBooks)
                AppMenuRow(
                  LucideIcons.calendarCheck2,
                  'books.periods'.tr,
                  () => Get.toNamed<void>(Routes.periods),
                ),
              if (web != null && access.isUnrestricted)
                AppMenuRow(
                  LucideIcons.userCog,
                  'level.manage'.tr,
                  () => ContactActions.web(web.replace(path: '/users')),
                  detail: 'level.manageHint'.tr,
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
              AppMenuRow(
                LucideIcons.logOut,
                'more.signOut'.tr,
                () => confirmSignOut(text: 'more.signOutText'.tr),
              ),
            ],
          ),
        ),
      ],
    );
  });
}

/// Tells people what their role lets them do here, so a missing button is no mystery.
class _LevelCard extends StatelessWidget {
  const _LevelCard(this.access);

  final AccessPolicy access;

  @override
  Widget build(BuildContext context) {
    final rights = [
      ('level.right.view', access.seesBooks),
      ('level.right.draft', access.draftsVouchers),
      ('level.right.post', access.postsVouchers),
      ('level.right.delete', access.deletesDrafts),
      ('level.right.control', access.controlsBooks),
      ('level.right.fees', access.canWrite(AppModule.finance)),
    ];
    return Padding(
      padding: const EdgeInsets.all(AppSpace.page),
      child: AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: AppSpace.sm,
          children: [
            Text('level.title'.tr, style: context.detailStyle),
            Text(
              AccountingLevel.of(access).label,
              style: context.textStyle(AppText.title, weight: FontWeight.w600),
            ),
            for (final (key, allowed) in rights) _Right(key.tr, allowed: allowed),
          ],
        ),
      ),
    );
  }
}

class _Right extends StatelessWidget {
  const _Right(this.text, {required this.allowed});

  final String text;
  final bool allowed;

  @override
  Widget build(BuildContext context) => Semantics(
    label: allowed ? 'level.yes'.tr : 'level.no'.tr,
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: AppSpace.sm,
      children: [
        Icon(
          allowed ? LucideIcons.check : LucideIcons.minus,
          size: 18,
          color: allowed ? context.colors.success : context.colors.mutedForeground,
        ),
        Expanded(
          child: Text(
            text,
            style: context.textStyle(
              AppText.body,
              color: allowed ? null : context.colors.mutedForeground,
            ),
          ),
        ),
      ],
    ),
  );
}
