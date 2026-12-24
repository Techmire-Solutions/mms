import 'dart:ui' show Locale, PlatformDispatcher;

import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart' show ThemeMode;
import 'package:shared_preferences/shared_preferences.dart';

/// Language and appearance, kept on this phone.
class SettingsController extends GetxController {
  SettingsController(this._preferences);

  static SettingsController get to => Get.find();

  static const _languageKey = 'mms.language';
  static const _themeKey = 'mms.theme';

  /// Each language is named in its own script, so it can be found by someone who cannot
  /// read the current one.
  static const languages = {'en': 'English', 'ur': 'اردو', 'ar': 'العربية', 'fa': 'فارسی'};

  final SharedPreferencesWithCache _preferences;

  final RxString language = 'en'.obs;
  final Rx<ThemeMode> themeMode = Rx(ThemeMode.system);

  Locale get locale => Locale(language.value);

  void restore() {
    final phone = PlatformDispatcher.instance.locale.languageCode;
    final saved = _preferences.getString(_languageKey) ?? phone;
    language.value = languages.containsKey(saved) ? saved : 'en';
    themeMode.value =
        ThemeMode.values.asNameMap()[_preferences.getString(_themeKey)] ?? ThemeMode.system;
    Get.locale = locale;
  }

  Future<void> setLanguage(String code) async {
    if (!languages.containsKey(code)) return;
    Get.locale = Locale(code);
    language.value = code;
    await _preferences.setString(_languageKey, code);
    // `.tr` does not listen for changes, so screens already open are rebuilt here.
    await Get.forceAppUpdate();
  }

  Future<void> setTheme(ThemeMode mode) async {
    themeMode.value = mode;
    await _preferences.setString(_themeKey, mode.name);
  }
}
