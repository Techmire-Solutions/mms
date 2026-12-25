import 'package:get/get.dart';

import '../session/access_policy.dart';
import '../widgets/app_display.dart';

/// Translated name of a server value such as `in_progress`; an unknown one is shown as is.
String statusLabel(String value) {
  final key = 'status.$value';
  final text = key.tr;
  return text == key ? value.replaceAll('_', ' ') : text;
}

/// Roles a workspace made itself have no translation, so their id is tidied instead.
String roleLabel(String role) {
  final key = 'role.${AccessPolicy.normalizeRole(role)}';
  final text = key.tr;
  return text == key ? role.replaceAll('_', ' ') : text;
}

AppTone statusTone(String value) => switch (value) {
  'active' ||
  'paid' ||
  'completed' ||
  'sent' ||
  'delivered' ||
  'redeemed' ||
  'posted' ||
  'open' => AppTone.success,
  'pending' ||
  'on_leave' ||
  'suspended' ||
  'blocked' ||
  'upcoming' ||
  'queued' ||
  'draft' => AppTone.warning,
  'overdue' || 'failed' || 'terminated' => AppTone.danger,
  'partial' || 'in_progress' || 'in_review' || 'read' => AppTone.info,
  _ => AppTone.neutral,
};

AppTone priorityTone(String value) => switch (value) {
  'urgent' || 'high' => AppTone.danger,
  'medium' => AppTone.warning,
  _ => AppTone.neutral,
};
