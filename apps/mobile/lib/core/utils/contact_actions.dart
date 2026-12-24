import 'package:get/get.dart';
import 'package:url_launcher/url_launcher.dart';

import '../widgets/app_overlays.dart';

/// Hands a number or address to the phone's own apps.
abstract final class ContactActions {
  static String _dialable(String phone) => phone.replaceAll(RegExp(r'[^\d+]'), '');

  static Future<void> call(String phone) => _open(Uri(scheme: 'tel', path: _dialable(phone)));

  static Future<void> sms(String phone) => _open(Uri(scheme: 'sms', path: _dialable(phone)));

  static Future<void> email(String address) => _open(Uri(scheme: 'mailto', path: address));

  /// WhatsApp only accepts international numbers, so a local one cannot be linked.
  static bool canWhatsApp(String phone) => RegExp(r'^\+\d{8,15}$').hasMatch(_dialable(phone));

  static Future<void> whatsApp(String phone) =>
      _open(Uri.https('wa.me', '/${_dialable(phone).replaceFirst('+', '')}'));

  static Future<void> web(Uri uri) => _open(uri);

  static Future<void> _open(Uri uri) async {
    try {
      if (await launchUrl(uri, mode: LaunchMode.externalApplication)) return;
    } on Exception {
      // Falls through to the same message as "no app can open this".
    }
    showToast('error.noApp'.tr);
  }
}
