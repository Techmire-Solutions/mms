import 'dart:ui' show Locale;

import 'accounts_ar.dart';
import 'accounts_en.dart';
import 'accounts_fa.dart';
import 'accounts_ur.dart';
import 'ar.dart';
import 'en.dart';
import 'fa.dart';
import 'ur.dart';

const Locale appFallbackLocale = Locale('en');

const Map<String, Map<String, String>> appTranslations = {
  'en': {...enStrings, ...enAccountsStrings},
  'ar': {...arStrings, ...arAccountsStrings},
  'ur': {...urStrings, ...urAccountsStrings},
  'fa': {...faStrings, ...faAccountsStrings},
};
