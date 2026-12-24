import 'package:flutter/foundation.dart';

/// Build-time settings. Override with `--dart-define=MMS_APP_DOMAIN=example.org`.
abstract final class AppConfig {
  static const String appDomain = String.fromEnvironment(
    'MMS_APP_DOMAIN',
    defaultValue: 'mmsv2.aabtaab.com',
  );

  static const Duration requestTimeout = Duration(seconds: 20);

  static const int pageSize = 30;
}

/// Turns what a person types on the connect screen into the API origin.
///
/// Accepts the short name (`noor-ul-huda`), the full host, or a pasted link. Plain
/// http is only honoured in debug builds, so credentials never leave a release build
/// unencrypted.
Uri? parseWorkspaceAddress(
  String input, {
  String domain = AppConfig.appDomain,
  bool allowHttp = !kReleaseMode,
}) {
  final trimmed = input.trim().toLowerCase();
  if (trimmed.isEmpty) return null;
  final insecure = allowHttp && trimmed.startsWith('http://');
  final bare = trimmed.replaceFirst(RegExp(r'^[a-z]+://'), '');
  final authority = bare.split(RegExp(r'[/?#]')).first;
  final parts = authority.split(':');
  if (parts.length > 2) return null;
  final host = parts.first.contains('.') ? parts.first : '${parts.first}.$domain';
  final label = RegExp(r'^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$');
  if (!host.split('.').every(label.hasMatch)) return null;
  final port = parts.length == 2 ? int.tryParse(parts.last) : null;
  if (parts.length == 2 && (port == null || port < 1 || port > 65535)) {
    return null;
  }
  return Uri(scheme: insecure ? 'http' : 'https', host: host, port: port);
}
