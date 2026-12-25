import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/utils/both.dart';
import '../../core/utils/json.dart';
import 'attendance_models.dart';

class RosterData {
  const RosterData({required this.entries, required this.marked, required this.locked});

  final List<RosterEntry> entries;

  /// Whether the server already holds marks for this day.
  final bool marked;
  final bool locked;
}

class AttendanceRepository {
  const AttendanceRepository(this._api);

  static const _pageLimit = 100;

  /// Enough for any real roster, and a stop if the server never says it is done.
  static const _maxPages = 20;

  final ApiClient _api;

  Future<List<Json>> _all(String path, String key, Json query) async {
    final rows = <Json>[];
    for (var page = 1; page <= _maxPages; page++) {
      final response = await _api.get(path, query: {...query, 'page': page, 'limit': _pageLimit});
      rows.addAll(response.list(key));
      if (!response.flag('hasMore')) break;
    }
    return rows;
  }

  /// Classes of running sessions, in session order.
  Future<List<ClassInfo>> classes() async {
    final sessions = await _all('/api/sessions', 'sessions', {'view': 'full'});
    return [
      for (final session in sessions)
        if (!const {'completed', 'cancelled', 'draft'}.contains(session.str('status')))
          for (final item in session.list('classes'))
            if (item.str('status') != 'inactive')
              ClassInfo.fromJson(item, sessionName: session.str('name')),
    ];
  }

  Future<List<ClassDay>> classDays(String date) async {
    final (classList, report) = await both(
      classes(),
      _api.get('/api/attendance/report-aggregates', query: {'dateFrom': date, 'dateTo': date}),
    );
    final rates = {
      for (final rate in report.object('overview').list('classRates')) rate.str('classId'): rate,
    };
    return [
      for (final info in classList)
        ClassDay(
          info: info,
          marked: rates[info.id]?.integer('total') ?? 0,
          present: rates[info.id]?.integer('presentCount') ?? 0,
        ),
    ];
  }

  Future<RosterData> roster(String classId, String date) async {
    final ((enrollments, response), day) = await both(
      both(
        _all('/api/enrollments', 'enrollments', {'classId': classId}),
        _api.get('/api/attendance/roster', query: {'classId': classId, 'date': date}),
      ),
      _api.get('/api/attendance/days/${Uri.encodeComponent(classId)}/$date'),
    );
    final records = {for (final r in response.list('records')) r.str('studentId'): r};
    final active = [
      for (final enrollment in enrollments)
        if (enrollmentActiveOn(enrollment, date)) enrollment,
    ];
    final students = await _students({...active.map((e) => e.str('studentId')), ...records.keys});
    final entries = <String, RosterEntry>{};
    for (final (index, enrollment) in active.indexed) {
      final id = enrollment.str('studentId');
      final student = students[id];
      final name = student?.str('name') ?? '';
      final record = records[id];
      entries[id] = record != null
          ? RosterEntry.fromRecord(record, name: name.isEmpty ? null : name)
          : RosterEntry(
              studentId: id,
              name: name.isEmpty ? enrollment.str('studentName') : name,
              rollNo: _rollNo(student, index),
            );
    }
    // A student who left the class since still shows on the day they were marked.
    for (final MapEntry(:key, :value) in records.entries) {
      entries.putIfAbsent(key, () => RosterEntry.fromRecord(value));
    }
    return RosterData(
      entries: entries.values.toList()..sort((a, b) => a.name.compareTo(b.name)),
      marked: records.isNotEmpty,
      locked: day.object('submission').flag('locked'),
    );
  }

  String _rollNo(Json? student, int index) {
    final gr = student?.str('grNumber') ?? '';
    return gr.isNotEmpty ? gr : 'STU-${(index + 1).toString().padLeft(3, '0')}';
  }

  Future<Map<String, Json>> _students(Set<String> ids) async {
    if (ids.isEmpty) return const {};
    try {
      final response = await _api.post('/api/students/resolve', {'ids': ids.toList()});
      return {for (final s in response.list('students')) s.str('id'): s};
    } on ApiException catch (error) {
      // Names on the enrollment are enough for a role that cannot open student records.
      if (error.isForbidden) return const {};
      rethrow;
    }
  }

  Future<void> save(List<Json> records, {String? overrideReason}) =>
      _api.put('/api/attendance/bulk', {'records': records, 'overrideReason': ?overrideReason});

  /// Compares queued marks with the server before a late send. Rows that already match are
  /// dropped (an earlier send got through but its answer was lost); null means someone
  /// else has marked the class since, so sending would overwrite their work.
  Future<List<Json>?> unsentRecords(String classId, String date, List<Json> records) async {
    final response = await _api.get(
      '/api/attendance/roster',
      query: {'classId': classId, 'date': date},
    );
    final onServer = {for (final r in response.list('records')) r.str('studentId'): r};
    final unsent = <Json>[];
    for (final record in records) {
      final existing = onServer[record.str('studentId')];
      if (existing != null) {
        const compared = ['status', 'timeIn', 'timeOut', 'notes'];
        if (compared.every((key) => existing.str(key) == record.str(key))) {
          continue;
        }
        if (existing['version'] != record['version']) return null;
      }
      unsent.add(record);
    }
    return unsent;
  }

  Future<void> submit(String classId, String date) =>
      _api.post('/api/attendance/days/${Uri.encodeComponent(classId)}/$date/submit');

  Future<void> reopen(String classId, String date, String reason) => _api.post(
    '/api/attendance/days/${Uri.encodeComponent(classId)}/$date/reopen',
    {'reason': reason},
  );
}

/// Port of `enrollmentActiveOn` in `@mms/contracts`: who belongs on a day's roster.
bool enrollmentActiveOn(Json enrollment, String day) {
  const released = {'cancelled', 'withdrawn', 'promoted', 'retained', 'graduated', 'left'};
  final startOn = enrollment.str('startOn');
  final start = startOn.isNotEmpty ? startOn : enrollment.str('enrolledDate');
  if (RegExp(r'^\d{4}-\d{2}-\d{2}').hasMatch(start) && day.compareTo(start.substring(0, 10)) < 0) {
    return false;
  }
  final status = enrollment.str('status');
  if (!released.contains(status)) return true;
  final endOn = enrollment.str('endOn');
  return status == 'withdrawn' && endOn.isNotEmpty && day.compareTo(endOn) <= 0;
}
