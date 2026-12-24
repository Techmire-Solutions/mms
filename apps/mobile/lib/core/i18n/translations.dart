import 'dart:ui' show Locale;

import 'ar.dart';
import 'en.dart';
import 'fa.dart';
import 'ur.dart';

const Locale appFallbackLocale = Locale('en');

const Map<String, Map<String, String>> appTranslations = {
  'en': enStrings,
  'ar': arStrings,
  'ur': urStrings,
  'fa': faStrings,
};
