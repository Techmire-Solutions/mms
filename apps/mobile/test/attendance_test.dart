import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:mms_mobile/core/network/api_client.dart';
import 'package:mms_mobile/core/session/access_policy.dart';
import 'package:mms_mobile/core/session/session_controller.dart';
import 'package:mms_mobile/core/session/session_models.dart';
import 'package:mms_mobile/core/storage/key_value_store.dart';
import 'package:mms_mobile/features/attendance/attendance_models.dart';
import 'package:mms_mobile/features/attendance/attendance_outbox.dart';
import 'package:mms_mobile/features/attendance/attendance_repository.dart';
import 'package:mms_mobile/features/attendance/roster_controller.dart';

import 'support/fake_server.dart';

const _save = 'PUT /api/attendance/bulk';
const _submit = 'POST /api/attendance/days/c1/2026-12-24/submit';
const _roster = 'GET /api/attendance/roster';

void main() {
  late FakeServer server;
  late MemoryStore store;
  late SessionController session;
  late AttendanceOutbox outbox;
  late RosterController roster;
  late List<Map<String, Object?>> onServer;

  Map<String, Object?> record(String student, String status, int version) => {
    'id': 'r-$student',
    'studentId': student,
    'studentName': student,
    'status': status,
    'version': version,
  };

  AppUser person(String id) => AppUser(id: id, name: id, email: '', role: 'teacher');

  setUp(() async {
    onServer = [];
    server = FakeServer()
      ..on(
        'GET /api/enrollments',
        (_) => ok({
          'enrollments': [
            for (final s in ['s1', 's2'])
              {'studentId': s, 'studentName': s, 'classId': 'c1', 'status': 'confirmed'},
          ],
        }),
      )
      ..on(_roster, (_) => ok({'records': onServer}))
      ..on('GET /api/attendance/days/c1/2026-12-24', (_) => ok({'submission': null}))
      ..on('POST /api/students/resolve', (_) => ok({'students': <Object?>[]}))
      ..on(_save, (_) => ok({}))
      ..on(_submit, (_) => ok({}));
    store = MemoryStore();
    final api = ApiClient(store: store, client: server.client)
      ..origin = Uri.parse('https://noor.mms.test');
    session = Get.put(SessionController(api: api, store: store));
    session.user.value = person('u1');
    session.access.value = AccessPolicy(
      role: 'teacher',
      customRoles: const {},
      modules: {for (final m in AppModule.values) m.gate},
    );
    final repository = AttendanceRepository(api);
    outbox = AttendanceOutbox(repository: repository, store: store, session: session);
    roster = RosterController(repository, outbox, (
      info: const ClassInfo(id: 'c1', name: 'Hifz A', sessionName: ''),
      date: '2026-12-24',
    ));
    await roster.load();
  });

  tearDown(Get.reset);

  test('starts with everyone present and sends every student', () async {
    expect(roster.entries.map((e) => e.status), everyElement(AttendanceStatus.present));
    roster.setStatus('s2', AttendanceStatus.absent);

    expect(await roster.save(submit: true), SaveOutcome.sent);
    final sent = server.bodyOf(_save)['records'] as List<dynamic>;
    expect(
      {for (final r in sent) (r as Map)['studentId']: r['status']},
      {'s1': 'present', 's2': 'absent'},
    );
    expect(server.count(_submit), 1);
    expect(roster.dirty.value, isFalse);
  });

  test('keeps the marks on the phone when offline, then sends them once', () async {
    server.offline = true;
    roster.setStatus('s2', AttendanceStatus.absent);
    expect(await roster.save(submit: true), SaveOutcome.queued);
    expect(outbox.mine, hasLength(1));

    server.offline = false;
    await Future.wait([outbox.flush(), outbox.flush()]);
    expect(outbox.mine, isEmpty);
    expect(
      server.requests.where((r) => r.method == 'PUT').length,
      2,
      reason: 'one failed, one sent',
    );
    expect(server.count(_submit), 1);
  });

  test('an untouched class submitted offline still carries its marks', () async {
    server.offline = true;
    await roster.save(submit: true);
    expect(outbox.mine.single.records, hasLength(2));
  });

  test('sends only the submit step when the marks already got through', () async {
    server.on(_submit, (_) => refuse(503, 'unavailable'));
    server.handlers[_submit] = (_) async => throw Exception('lost');
    expect(await roster.save(submit: true), SaveOutcome.queued);
    expect(outbox.mine.single.records, isEmpty);

    server.on(_submit, (_) => ok({}));
    await outbox.flush();
    expect(server.count(_save), 1);
    expect(outbox.mine, isEmpty);
  });

  test('never overwrites marks a colleague made in the meantime', () async {
    server.offline = true;
    roster.setStatus('s2', AttendanceStatus.absent);
    await roster.save(submit: false);
    final before = server.count(_save);

    server.offline = false;
    onServer = [record('s1', 'late', 3), record('s2', 'present', 3)];
    await outbox.flush();
    expect(server.count(_save), before);
    expect(outbox.mine.single.failure, AttendanceOutbox.staleWrite);

    await outbox.flush();
    expect(server.count(_save), before, reason: 'a refused class waits for a person');
  });

  test('a refused save stays queued with the reason instead of vanishing', () async {
    server.offline = true;
    await roster.save(submit: false);
    server
      ..offline = false
      ..on(_save, (_) => refuse(422, 'attendance_day_locked'));
    await outbox.flush();
    expect(outbox.mine.single.failure, 'attendance_day_locked');
  });

  test('another person on the same phone neither sees nor sends them', () async {
    server.offline = true;
    await roster.save(submit: false);
    server.offline = false;
    final before = server.count(_save);

    session.user.value = person('u2');
    await outbox.flush();
    expect(outbox.mine, isEmpty);
    expect(server.count(_save), before);

    session.user.value = person('u1');
    expect(outbox.mine, hasLength(1));
  });

  test('survives the app being closed', () async {
    server.offline = true;
    await roster.save(submit: true);
    final reopened = AttendanceOutbox(
      repository: AttendanceRepository(session.api),
      store: store,
      session: session,
    );
    await reopened.restore();
    expect(reopened.mine.single.toJson(), outbox.mine.single.toJson());
    expect(jsonEncode(store.values), contains('Hifz A'));
  });

  test('asks for a reason, or reports a conflict, instead of queueing', () async {
    server.on(_save, (_) => refuse(422, 'attendance_override_reason_required'));
    expect(await roster.save(submit: false), SaveOutcome.needsReason);
    server.on(_save, (_) => refuse(409, 'stale_write'));
    expect(await roster.save(submit: false), SaveOutcome.conflict);
    expect(outbox.mine, isEmpty);
  });
}
