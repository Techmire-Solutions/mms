import 'package:get/get.dart';
import 'package:intl/intl.dart';

String get _locale => Get.locale?.languageCode ?? 'en';

/// `YYYY-MM-DD` for the API, always in Latin digits.
String isoDay(DateTime date) =>
    '${date.year.toString().padLeft(4, '0')}-'
    '${date.month.toString().padLeft(2, '0')}-'
    '${date.day.toString().padLeft(2, '0')}';

/// 24-hour `HH:mm`, the only time format the attendance API accepts.
String clockText(int hour, int minute) =>
    '${hour.toString().padLeft(2, '0')}:${minute.toString().padLeft(2, '0')}';

/// Date-only strings stay on their calendar day; timestamps move to the phone's zone.
DateTime? parseDate(String value) {
  final day = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(value);
  if (day != null) {
    return DateTime(int.parse(day[1]!), int.parse(day[2]!), int.parse(day[3]!));
  }
  return DateTime.tryParse(value)?.toLocal();
}

/// Digits stay Latin in every language, like the web app, so dates and sums match.
String formatDay(DateTime? date, {String pattern = 'd MMM y'}) =>
    date == null ? '' : latinDigits(DateFormat(pattern, _locale).format(date));

String formatDayText(String value, {String pattern = 'd MMM y'}) =>
    formatDay(parseDate(value), pattern: pattern);

String formatLongDay(DateTime date) => formatDay(date, pattern: 'EEEE, d MMMM');

String formatCount(num value) => NumberFormat.decimalPattern('en').format(value);

/// Currency code first, as the web app prints it. The isolate marks keep the amount in
/// one piece inside right-to-left text.
String formatMoney(num amount, String currency) {
  final whole = amount == amount.roundToDouble();
  final format = NumberFormat(whole ? '#,##0' : '#,##0.00', 'en');
  return '\u2066${currency.isEmpty ? '' : '$currency '}${format.format(amount)}\u2069';
}

/// Keeps codes, phone numbers and times left-to-right inside Arabic-script text.
String ltr(String value) => value.isEmpty ? '' : '\u2066$value\u2069';

/// Money typed by hand, in minor units; null when it is not a positive amount with at
/// most two decimals.
int? parseMinorUnits(String input) {
  final clean = latinDigits(input).replaceAll(RegExp(r'[,\s\u066C]'), '').replaceAll('\u066B', '.');
  final match = RegExp(r'^(\d{1,12})(?:\.(\d{1,2}))?$').firstMatch(clean);
  if (match == null) return null;
  final minor = int.parse(match[1]!) * 100 + int.parse((match[2] ?? '').padRight(2, '0'));
  return minor > 0 ? minor : null;
}

int toMinorUnits(num amount) => (amount * 100).round();

num fromMinorUnits(int minor) => minor % 100 == 0 ? minor ~/ 100 : minor / 100;

/// Digits typed on an Arabic, Urdu or Persian keyboard, as the API needs them.
String latinDigits(String input) =>
    input.replaceAllMapped(RegExp('[\u0660-\u0669\u06F0-\u06F9]'), (m) {
      final code = m[0]!.codeUnitAt(0);
      return '${code >= 0x06F0 ? code - 0x06F0 : code - 0x0660}';
    });

String initials(String name) {
  final words = name.split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
  if (words.isEmpty) return '?';
  final picked = words.length == 1 ? [words.first] : [words.first, words.last];
  return picked.map((w) => String.fromCharCode(w.runes.first).toUpperCase()).join();
}
