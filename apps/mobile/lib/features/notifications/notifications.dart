import 'dart:async';

import 'package:get/get.dart';

import '../../core/network/api_client.dart';
import '../../core/utils/json.dart';

class AppNotification {
  const AppNotification({
    required this.id,
    required this.kind,
    required this.subject,
    required this.context,
    required this.createdAt,
    required this.read,
  });

  factory AppNotification.fromJson(Json json) => AppNotification(
    id: json.str('id'),
    kind: json.str('kind'),
    subject: json.str('subjectLabel'),
    context: json.str('contextLabel'),
    createdAt: DateTime.tryParse(json.str('createdAt'))?.toLocal(),
    read: json.flag('read'),
  );

  final String id;
  final String kind;
  final String subject;
  final String context;
  final DateTime? createdAt;
  final bool read;

  AppNotification asRead() => AppNotification(
    id: id,
    kind: kind,
    subject: subject,
    context: context,
    createdAt: createdAt,
    read: true,
  );
}

/// Reads the list again when a screen is using it.
Future<void> refreshNotifications() async {
  if (Get.isRegistered<NotificationsController>()) {
    await Get.find<NotificationsController>().load();
  }
}

class NotificationsController extends GetxController {
  NotificationsController(this._api);

  final ApiClient _api;

  final RxList<AppNotification> items = <AppNotification>[].obs;
  final RxBool loading = false.obs;
  final Rxn<Object> error = Rxn();

  int get unread => items.where((n) => !n.read).length;

  @override
  void onInit() {
    super.onInit();
    unawaited(load());
  }

  Future<void> load() async {
    loading.value = true;
    error.value = null;
    try {
      final response = await _api.get('/api/notifications');
      items.assignAll(response.list('notifications').map(AppNotification.fromJson));
    } on Exception catch (e) {
      error.value = e;
    }
    loading.value = false;
  }

  Future<void> markRead(AppNotification item) async {
    if (item.read) return;
    final index = items.indexWhere((n) => n.id == item.id);
    if (index >= 0) items[index] = item.asRead();
    await _tell('/api/notifications/${Uri.encodeComponent(item.id)}/read');
  }

  Future<void> markAllRead() async {
    items.assignAll([for (final n in items) n.asRead()]);
    await _tell('/api/notifications/read-all');
  }

  /// The dot clears at once; if the server did not hear it, the list is put right.
  Future<void> _tell(String path) async {
    try {
      await _api.post(path);
    } on Exception {
      await load();
    }
  }
}
