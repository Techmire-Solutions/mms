import 'package:get/get.dart';

import '../../core/widgets/app_overlays.dart';
import 'settings_controller.dart';

Future<void> pickLanguage() async {
  final settings = SettingsController.to;
  final code = await showAppPicker<String>(
    title: 'settings.language'.tr,
    selected: settings.language.value,
    choices: [
      for (final MapEntry(:key, :value) in SettingsController.languages.entries)
        (value: key, label: value),
    ],
  );
  if (code != null) await settings.setLanguage(code);
}
