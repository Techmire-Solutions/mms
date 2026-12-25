import 'package:get/get.dart';

import '../core/network/api_client.dart';
import '../core/session/access_policy.dart';
import '../core/session/session_controller.dart';
import '../features/attendance/attendance_outbox.dart';
import '../features/attendance/attendance_repository.dart';
import '../features/attendance/class_list_controller.dart';
import '../features/attendance/roster_controller.dart';
import '../features/attendance/roster_view.dart';
import '../features/fees/fee_controllers.dart';
import '../features/fees/fee_repository.dart';
import '../features/home/home_controller.dart';
import '../features/more/records.dart';
import '../features/more/records_view.dart';
import '../features/notifications/notifications.dart';
import '../features/notifications/notifications_view.dart';
import '../features/people/people_controllers.dart';
import '../features/people/people_models.dart';
import '../features/people/people_repository.dart';
import '../features/people/person_details.dart';
import '../features/shell/shell_view.dart';
import '../features/tasks/new_task_view.dart';
import '../features/tasks/task_controllers.dart';
import '../features/tasks/task_repository.dart';
import '../features/tasks/tasks_view.dart';
import 'routes.dart';
import 'shared_pages.dart';

ApiClient get _api => SessionController.to.api;
AttendanceRepository get _attendance => AttendanceRepository(_api);
FeeRepository get _fees => FeeRepository(_api);
PeopleRepository get _people => PeopleRepository(_api);
TaskRepository get _tasks => TaskRepository(_api);

/// Every screen of the staff app with the controllers it owns. GetX disposes them with the
/// route.
final List<GetPage<dynamic>> appPages = [
  ...sharedPages,
  GetPage(
    name: Routes.shell,
    page: ShellView.new,
    binding: BindingsBuilder<dynamic>(() {
      Get
        ..put(ShellController())
        ..put(NotificationsController(_api))
        ..lazyPut(() => HomeController(_attendance, _fees))
        ..lazyPut(() => ClassListController(_attendance, Get.find<AttendanceOutbox>()))
        ..lazyPut(PeopleController.new)
        ..lazyPut(() => StudentsController(_people))
        ..lazyPut(() => ContactsController(_people))
        ..lazyPut(() => StaffController(_people))
        ..lazyPut(() => FeesController(_fees));
    }),
  ),
  GetPage(
    name: Routes.roster,
    page: RosterView.new,
    binding: BindingsBuilder.put(
      () => RosterController(
        _attendance,
        Get.find<AttendanceOutbox>(),
        Get.arguments as RosterTarget,
      ),
    ),
  ),
  GetPage(
    name: Routes.student,
    page: StudentDetailView.new,
    binding: BindingsBuilder.put(
      () => StudentDetailController(_people, _fees, Get.arguments as Student),
    ),
  ),
  GetPage(
    name: Routes.contact,
    page: () => ContactDetailView(contact: Get.arguments as Contact),
  ),
  GetPage(
    name: Routes.staff,
    page: () => StaffDetailView(member: Get.arguments as StaffMember),
  ),
  GetPage(
    name: Routes.tasks,
    page: TasksView.new,
    binding: BindingsBuilder.put(() => TasksController(_tasks)),
  ),
  GetPage(
    name: Routes.newTask,
    page: NewTaskView.new,
    binding: BindingsBuilder.put(() => NewTaskController(_tasks)),
  ),
  GetPage(
    name: Routes.notifications,
    page: () => NotificationsView(
      onOpen: (item) {
        final access = SessionController.to.access.value;
        if (item.kind.startsWith('task_') && access.canRead(AppModule.tasks)) {
          Get.toNamed<void>(Routes.tasks);
        }
      },
    ),
  ),
  GetPage(
    name: Routes.records,
    page: RecordsView.new,
    binding: BindingsBuilder.put(() => RecordsController(_api, Get.arguments as RecordKind)),
  ),
];
