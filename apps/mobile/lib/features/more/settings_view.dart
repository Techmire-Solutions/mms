import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/session/session_controller.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import 'language_picker.dart';
import 'settings_controller.dart';

class SettingsView extends GetView<SettingsController> {
  const SettingsView({super.key});

  Future<void> _pickTheme() async {
    final mode = await showAppPicker<ThemeMode>(
      title: 'settings.theme'.tr,
      selected: controller.themeMode.value,
      choices: [
        for (final mode in ThemeMode.values) (value: mode, label: 'settings.theme.${mode.name}'.tr),
      ],
    );
    if (mode != null) await controller.setTheme(mode);
  }

  @override
  Widget build(BuildContext context) => Obx(
    () => AppPage(
      title: 'settings.title'.tr,
      child: ListView(
        children: [
          AppListRow(
            leading: const Icon(LucideIcons.languages, size: 22),
            title: 'settings.language'.tr,
            detail: SettingsController.languages[controller.language.value],
            chevron: true,
            onTap: pickLanguage,
          ),
          AppListRow(
            leading: const Icon(LucideIcons.sunMoon, size: 22),
            title: 'settings.theme'.tr,
            detail: 'settings.theme.${controller.themeMode.value.name}'.tr,
            chevron: true,
            onTap: _pickTheme,
          ),
          AppListRow(
            leading: const Icon(LucideIcons.keyRound, size: 22),
            title: 'auth.changeTitle'.tr,
            chevron: true,
            onTap: () => Get.toNamed<void>(Routes.changePassword),
          ),
          AppListRow(
            leading: const Icon(LucideIcons.globe, size: 22),
            title: 'settings.workspace'.tr,
            detail: ltr(SessionController.to.workspace.value?.host ?? ''),
          ),
        ],
      ),
    ),
  );
}
