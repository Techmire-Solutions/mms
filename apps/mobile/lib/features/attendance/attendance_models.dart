import '../../core/utils/json.dart';
import '../../core/widgets/app_display.dart';

enum AttendanceStatus {
  present('present', AppTone.success),
  absent('absent', AppTone.danger),
  late('late', AppTone.warning),
  halfDay('half_day', AppTone.primary),
  excused('excused', AppTone.info);

  const AttendanceStatus(this.wire, this.tone);

  final String wire;
  final AppTone tone;

  String get labelKey => 'attendance.$name';
  String get letterKey => 'attendance.$name.short';

  /// Absent and excused students have no arrival time; the others must have one.
  bool get hasTimes => this != absent && this != excused;

  static AttendanceStatus parse(String wire) =>
      values.firstWhere((s) => s.wire == wire, orElse: () => present);
}

/// A class as the attendance screens need it.
class ClassInfo {
  const ClassInfo({
    required this.id,
    required this.name,
    required this.sessionName,
    this.teacher = '',
    this.room = '',
    this.enrolled = 0,
  });

  factory ClassInfo.fromJson(Json json, {required String sessionName}) => ClassInfo(
    id: json.str('id'),
    name: json.str('name'),
    sessionName: sessionName,
    teacher: json.str('facultyName'),
    room: json.str('room'),
    enrolled: json.integer('enrolled'),
  );

  final String id;
  final String name;
  final String sessionName;
  final String teacher;
  final String room;
  final int enrolled;
}

/// How much of a class is marked on one day.
class ClassDay {
  const ClassDay({required this.info, this.marked = 0, this.present = 0});

  final ClassInfo info;
  final int marked;
  final int present;

  bool get isMarked => marked > 0;
}

/// One student on the marking screen. Immutable, so a changed row is a new value.
class RosterEntry {
  const RosterEntry({
    required this.studentId,
    required this.name,
    required this.rollNo,
    this.status = AttendanceStatus.present,
    this.timeIn = defaultTimeIn,
    this.timeOut = defaultTimeOut,
    this.note = '',
    this.recordId,
    this.version,
    this.problem,
  });

  factory RosterEntry.fromRecord(Json json, {String? name}) => RosterEntry(
    studentId: json.str('studentId'),
    name: name ?? json.str('studentName'),
    rollNo: json.str('rollNo'),
    status: AttendanceStatus.parse(json.str('status')),
    timeIn: json.str('timeIn'),
    timeOut: json.str('timeOut'),
    note: json.str('notes'),
    recordId: json.str('id'),
    version: json['version'] is int ? json.integer('version') : null,
  );

  /// The same starting times the web marking grid uses.
  static const defaultTimeIn = '07:00';
  static const defaultTimeOut = '08:30';

  final String studentId;
  final String name;
  final String rollNo;
  final AttendanceStatus status;
  final String timeIn;
  final String timeOut;
  final String note;
  final String? recordId;

  /// Echoed back so the server can refuse to overwrite a newer mark.
  final int? version;

  /// Why the server refused this row, if it did.
  final String? problem;

  RosterEntry copyWith({
    AttendanceStatus? status,
    String? timeIn,
    String? timeOut,
    String? note,
    String? problem,
  }) => RosterEntry(
    studentId: studentId,
    name: name,
    rollNo: rollNo,
    status: status ?? this.status,
    timeIn: timeIn ?? this.timeIn,
    timeOut: timeOut ?? this.timeOut,
    note: note ?? this.note,
    recordId: recordId,
    version: version,
    problem: problem,
  );

  /// Moves to [next] and keeps the times consistent with it. [now] stamps a late arrival.
  RosterEntry withStatus(AttendanceStatus next, {String? now}) {
    if (!next.hasTimes) return copyWith(status: next, timeIn: '', timeOut: '');
    final arrival = next == AttendanceStatus.late && now != null
        ? now
        : timeIn.isEmpty
        ? defaultTimeIn
        : timeIn;
    final leaving = timeOut.isEmpty ? defaultTimeOut : timeOut;
    return copyWith(
      status: next,
      timeIn: arrival,
      // A clock time after the usual end would otherwise leave before it arrived.
      timeOut: leaving.compareTo(arrival) > 0 ? leaving : '',
    );
  }

  Json toRecord({required String classId, required String date}) => {
    'id': recordId ?? '$classId-$date-$studentId',
    'classId': classId,
    'date': date,
    'studentId': studentId,
    'studentName': name,
    'rollNo': rollNo,
    'status': status.wire,
    'timeIn': timeIn,
    'timeOut': timeOut,
    'notes': note,
    'version': ?version,
  };
}

typedef RosterCounts = ({int present, int late, int absent, int excused});

/// Half days count as present, as they do in the web summary bar.
RosterCounts countRoster(Iterable<RosterEntry> entries) {
  var present = 0, late = 0, absent = 0, excused = 0;
  for (final entry in entries) {
    switch (entry.status) {
      case AttendanceStatus.present || AttendanceStatus.halfDay:
        present++;
      case AttendanceStatus.late:
        late++;
      case AttendanceStatus.absent:
        absent++;
      case AttendanceStatus.excused:
        excused++;
    }
  }
  return (present: present, late: late, absent: absent, excused: excused);
}
