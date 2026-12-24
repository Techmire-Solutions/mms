import 'package:get/get.dart';

import '../widgets/app_display.dart';

/// Translated name of a server value such as `in_progress`; an unknown one is shown as is.
String statusLabel(String value) {
  final key = 'status.$value';
  final text = key.tr;
  return text == key ? value.replaceAll('_', ' ') : text;
}

AppTone statusTone(String value) => switch (value) {
  'active' || 'paid' || 'completed' || 'sent' || 'delivered' || 'redeemed' => AppTone.success,
  'pending' || 'on_leave' || 'suspended' || 'blocked' || 'upcoming' || 'queued' => AppTone.warning,
  'overdue' || 'failed' || 'terminated' => AppTone.danger,
  'partial' || 'in_progress' || 'in_review' || 'read' => AppTone.info,
  _ => AppTone.neutral,
};

AppTone priorityTone(String value) => switch (value) {
  'urgent' || 'high' => AppTone.danger,
  'medium' => AppTone.warning,
  _ => AppTone.neutral,
};
