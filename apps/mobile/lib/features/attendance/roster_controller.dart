import 'dart:async';

import 'package:get/get.dart';

import '../../core/network/api_exception.dart';
import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import 'attendance_models.dart';
import 'attendance_outbox.dart';
import 'attendance_repository.dart';
import 'class_list_controller.dart';

typedef RosterTarget = ({ClassInfo info, String date});

/// How a save ended, for the view to react to.
enum SaveOutcome { sent, queued, needsReason, conflict, refused }

class RosterController extends GetxController {
  RosterController(this._repository, this._outbox, this.target);

  final AttendanceRepository _repository;
  final AttendanceOutbox _outbox;
  final RosterTarget target;

  final RxList<RosterEntry> entries = <RosterEntry>[].obs;
  final RxBool loading = true.obs;
  final RxBool saving = false.obs;

  /// Something here is not on the server yet, so saving makes sense.
  final RxBool dirty = false.obs;

  /// Changed on this screen since it opened. Marks already kept on the phone do not count.
  final RxBool edited = false.obs;
  final RxBool locked = false.obs;
  final RxBool marked = false.obs;
  final Rxn<Object> error = Rxn();

  /// A server code or message about the whole class, shown above the list.
  final RxnString refusal = RxnString();

  bool get canWrite => SessionController.to.access.value.canWrite(AppModule.attendance);

  RosterCounts get counts => countRoster(entries);

  @override
  void onInit() {
    super.onInit();
    unawaited(load());
  }

  Future<void> load() async {
    loading.value = true;
    error.value = null;
    refusal.value = null;
    edited.value = false;
    final waiting = _outbox.find(target.info.id, target.date);
    try {
      final roster = await _repository.roster(target.info.id, target.date);
      entries.assignAll(waiting == null ? roster.entries : _overlay(roster.entries, waiting));
      locked.value = roster.locked;
      marked.value = roster.marked;
      dirty.value = waiting != null;
    } on Exception catch (e) {
      // Offline, but this class was already marked here: show those marks.
      if (e is NetworkException && waiting != null && waiting.records.isNotEmpty) {
        entries.assignAll(waiting.records.map(RosterEntry.fromRecord));
        dirty.value = true;
      } else {
        error.value = e;
      }
    }
    refusal.value = waiting?.failure;
    loading.value = false;
  }

  /// Unsent choices win, but take the server's latest version so that saving after a
  /// conflict is a decision made with the current roster on screen.
  List<RosterEntry> _overlay(List<RosterEntry> current, PendingRoster waiting) {
    final unsent = {for (final r in waiting.records) r['studentId']: RosterEntry.fromRecord(r)};
    return [
      for (final entry in current)
        if (unsent[entry.studentId] case final mine?)
          entry.copyWith(
            status: mine.status,
            timeIn: mine.timeIn,
            timeOut: mine.timeOut,
            note: mine.note,
          )
        else
          entry,
    ];
  }

  void setStatus(String studentId, AttendanceStatus status) {
    final isToday = target.date == isoDay(DateTime.now());
    final now = DateTime.now();
    final clock = clockText(now.hour, now.minute);
    _update(studentId, (e) => e.withStatus(status, now: isToday ? clock : null));
  }

  void updateEntry(RosterEntry entry) => _update(entry.studentId, (_) => entry);

  void _update(String studentId, RosterEntry Function(RosterEntry) change) {
    final index = entries.indexWhere((e) => e.studentId == studentId);
    if (index < 0 || !canWrite || saving.value) return;
    entries[index] = change(entries[index]);
    dirty.value = true;
    edited.value = true;
  }

  Future<SaveOutcome> save({required bool submit, String? overrideReason}) async {
    if (saving.value) return SaveOutcome.refused;
    saving.value = true;
    refusal.value = null;
    final records = [
      for (final e in entries) e.toRecord(classId: target.info.id, date: target.date),
    ];
    var saved = false;
    try {
      await _repository.save(records, overrideReason: overrideReason);
      saved = true;
      await _outbox.discard(target.info.id, target.date);
      dirty.value = false;
      edited.value = false;
      if (submit) await _repository.submit(target.info.id, target.date);
      _refreshClassList();
      return SaveOutcome.sent;
    } on NetworkException {
      await _outbox.add(
        classId: target.info.id,
        className: target.info.name,
        date: target.date,
        // Saved but not submitted: only the submit step is still owed.
        records: saved ? const [] : records,
        submit: submit,
      );
      dirty.value = false;
      edited.value = false;
      _refreshClassList();
      return SaveOutcome.queued;
    } on ApiException catch (e) {
      return _refused(e);
    } on SessionEndedException {
      return SaveOutcome.refused;
    } finally {
      saving.value = false;
    }
  }

  SaveOutcome _refused(ApiException e) {
    if (e.type == 'attendance_override_reason_required') {
      return SaveOutcome.needsReason;
    }
    if (e.type == AttendanceOutbox.staleWrite) return SaveOutcome.conflict;
    final rows = e.body.list('errors');
    final details = rows.isEmpty ? e.body.object('details').list('errors') : rows;
    if (details.isNotEmpty) {
      final problems = {for (final d in details) d['studentId']: d.str('code')};
      entries.assignAll([
        for (final entry in entries) entry.copyWith(problem: problems[entry.studentId]),
      ]);
    }
    refusal.value = e.type.startsWith('attendance_') ? e.type : e.message;
    return SaveOutcome.refused;
  }

  void _refreshClassList() {
    if (Get.isRegistered<ClassListController>()) {
      unawaited(Get.find<ClassListController>().load());
    }
  }
}

/// Server codes the app can explain in the person's language.
String attendanceProblemText(String code) {
  final key = 'attendance.problem.$code';
  final text = key.tr;
  return text == key ? code : text;
}
