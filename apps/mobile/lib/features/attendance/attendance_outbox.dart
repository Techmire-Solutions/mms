import 'dart:async';
import 'dart:convert';

import 'package:get/get.dart';

import '../../core/network/api_exception.dart';
import '../../core/session/session_controller.dart';
import '../../core/storage/key_value_store.dart';
import '../../core/utils/json.dart';
import 'attendance_repository.dart';

/// A marked class that has not reached the server yet.
class PendingRoster {
  const PendingRoster({
    required this.scope,
    required this.classId,
    required this.className,
    required this.date,
    required this.records,
    required this.submit,
    this.failure,
  });

  factory PendingRoster.fromJson(Json json) => PendingRoster(
    scope: json.str('scope'),
    classId: json.str('classId'),
    className: json.str('className'),
    date: json.str('date'),
    records: json.list('records'),
    submit: json.flag('submit'),
    failure: json['failure'] is String ? json.str('failure') : null,
  );

  final String scope;
  final String classId;
  final String className;
  final String date;

  /// Empty once the marks are saved and only the submit step is left.
  final List<Json> records;
  final bool submit;

  /// The server's reason for refusing it. Needs a person, so it is not retried by itself.
  final String? failure;

  bool matches(String classId, String date) => this.classId == classId && this.date == date;

  bool sameDay(PendingRoster other) => scope == other.scope && matches(other.classId, other.date);

  PendingRoster copyWith({List<Json>? records, String? failure}) => PendingRoster(
    scope: scope,
    classId: classId,
    className: className,
    date: date,
    records: records ?? this.records,
    submit: submit,
    failure: failure,
  );

  Json toJson() => {
    'scope': scope,
    'classId': classId,
    'className': className,
    'date': date,
    'records': records,
    'submit': submit,
    'failure': failure,
  };
}

/// Keeps attendance marked without internet and sends it later: at most one entry per
/// class and day, only for the person who marked it, one send at a time.
class AttendanceOutbox extends GetxController {
  AttendanceOutbox({required this._repository, required this._store, required this._session});

  static const _key = 'mms.attendance.outbox';

  /// The server's own code for "someone else changed this".
  static const staleWrite = 'stale_write';

  final AttendanceRepository _repository;
  final KeyValueStore _store;
  final SessionController _session;

  final RxList<PendingRoster> _entries = <PendingRoster>[].obs;
  final RxBool sending = false.obs;
  Future<void>? _flushing;

  List<PendingRoster> get mine =>
      _entries.where((e) => _session.isSignedIn && e.scope == _session.scope).toList();

  Future<void> restore() async {
    final source = await _store.read(_key);
    if (source == null) return;
    try {
      _entries.assignAll(asJsonList(jsonDecode(source)).map(PendingRoster.fromJson));
    } on FormatException {
      await _store.delete(_key);
    }
  }

  PendingRoster? find(String classId, String date) =>
      mine.firstWhereOrNull((e) => e.matches(classId, date));

  Future<void> add({
    required String classId,
    required String className,
    required String date,
    required List<Json> records,
    required bool submit,
  }) async {
    final entry = PendingRoster(
      scope: _session.scope,
      classId: classId,
      className: className,
      date: date,
      records: records,
      submit: submit,
    );
    _entries
      ..removeWhere(entry.sameDay)
      ..add(entry);
    await _persist();
  }

  Future<void> discard(String classId, String date) async {
    _entries.removeWhere((e) => e.scope == _session.scope && e.matches(classId, date));
    await _persist();
  }

  Future<void> flush() => _flushing ??= _flush().whenComplete(() {
    _flushing = null;
    sending.value = false;
  });

  Future<void> _flush() async {
    final waiting = mine.where((e) => e.failure == null).toList();
    if (waiting.isEmpty) return;
    sending.value = true;
    for (final entry in waiting) {
      try {
        await _send(entry);
      } on NetworkException {
        return;
      } on SessionEndedException {
        return;
      }
    }
  }

  Future<void> _send(PendingRoster entry) async {
    try {
      var current = entry;
      if (current.records.isNotEmpty) {
        final unsent = await _repository.unsentRecords(
          current.classId,
          current.date,
          current.records,
        );
        if (unsent == null) {
          await _replace(current, current.copyWith(failure: staleWrite));
          return;
        }
        if (unsent.isNotEmpty) await _repository.save(unsent);
        // The marks are safe now. Remember that, so a lost connection before the submit
        // does not send them twice.
        final saved = current.copyWith(records: const []);
        if (!await _replace(current, saved)) return;
        current = saved;
      }
      if (current.submit) {
        await _repository.submit(current.classId, current.date);
      }
      await _replace(current, null);
    } on ApiException catch (error) {
      if (error.status >= 500 || error.isRateLimited) {
        throw const NetworkException();
      }
      final latest = _entries.firstWhereOrNull(entry.sameDay) ?? entry;
      await _replace(latest, latest.copyWith(failure: error.type));
    }
  }

  /// Swaps [from] for [to] unless the person re-marked the class in the meantime.
  Future<bool> _replace(PendingRoster from, PendingRoster? to) async {
    final index = _entries.indexWhere((e) => identical(e, from));
    if (index < 0) return false;
    if (to == null) {
      _entries.removeAt(index);
    } else {
      _entries[index] = to;
    }
    await _persist();
    return true;
  }

  Future<void> _persist() => _entries.isEmpty
      ? _store.delete(_key)
      : _store.write(_key, jsonEncode(_entries.map((e) => e.toJson()).toList()));
}
