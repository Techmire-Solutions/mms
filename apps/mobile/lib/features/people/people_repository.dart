import '../../core/network/api_client.dart';
import '../../core/paging/paged_controller.dart';
import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import 'people_models.dart';

class PeopleRepository {
  const PeopleRepository(this._api);

  final ApiClient _api;

  Json _query(PageRequest request, [Json extra = const {}]) => {
    'page': request.page,
    'limit': request.limit,
    'search': request.search,
    ...extra,
  };

  Future<PageResult<Student>> students(PageRequest request, {String filter = 'all'}) async =>
      PageResult.fromJson(
        await _api.get(
          '/api/students',
          query: _query(request, {
            'quickFilter': filter == 'all' ? null : filter,
            'sortField': 'name',
            'sortDir': 'asc',
          }),
        ),
        'students',
        Student.fromJson,
      );

  Future<PageResult<Contact>> contacts(PageRequest request, {String filter = 'all'}) async =>
      PageResult.fromJson(
        await _api.get(
          '/api/contacts',
          query: _query(request, {
            'quickFilter': filter == 'all' ? null : filter,
            'sortField': 'name',
            'sortDir': 'asc',
          }),
        ),
        'contacts',
        Contact.fromJson,
      );

  Future<PageResult<StaffMember>> staff(PageRequest request) async => PageResult.fromJson(
    await _api.get('/api/faculty', query: _query(request)),
    'faculty',
    StaffMember.fromJson,
  );

  /// Current class and the last 30 days of attendance.
  Future<StudentSummary> studentSummary(String studentId) async {
    final enrollments = (await _api.get(
      '/api/enrollments',
      query: {'studentId': studentId, 'status': 'confirmed', 'limit': 1},
    )).list('enrollments');
    if (enrollments.isEmpty) return const StudentSummary();
    final enrollment = enrollments.first;
    final now = DateTime.now();
    final report = await _api.get(
      '/api/attendance/report-aggregates',
      query: {
        'classId': enrollment.str('classId'),
        'dateFrom': isoDay(DateTime(now.year, now.month, now.day - 30)),
        'dateTo': isoDay(now),
      },
    );
    final rate = report
        .object('overview')
        .list('studentRates')
        .where((r) => r.str('studentId') == studentId)
        .firstOrNull;
    return StudentSummary(
      className: enrollment.str('className'),
      present: rate?.integer('presentCount') ?? 0,
      total: rate?.integer('total') ?? 0,
    );
  }
}
