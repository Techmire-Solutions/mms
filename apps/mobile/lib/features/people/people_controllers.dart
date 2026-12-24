import 'dart:async';

import 'package:get/get.dart';

import '../../core/paging/paged_controller.dart';
import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import '../fees/fee_models.dart';
import '../fees/fee_repository.dart';
import 'people_models.dart';
import 'people_repository.dart';

enum PeopleTab {
  students(AppModule.students),
  contacts(AppModule.contacts),
  staff(AppModule.faculty);

  const PeopleTab(this.module);

  final AppModule module;
}

/// Which directory the People tab shows; only the ones this person may read.
class PeopleController extends GetxController {
  final Rx<PeopleTab> _tab = Rx(PeopleTab.students);

  List<PeopleTab> get tabs {
    final access = SessionController.to.access.value;
    return PeopleTab.values.where((t) => access.canRead(t.module)).toList();
  }

  PeopleTab get tab {
    final allowed = tabs;
    return allowed.contains(_tab.value) || allowed.isEmpty ? _tab.value : allowed.first;
  }

  void select(PeopleTab value) => _tab.value = value;
}

abstract class FilteredController<T> extends PagedController<T> {
  final RxString filter = 'all'.obs;

  void applyFilter(String value) {
    if (value == filter.value) return;
    filter.value = value;
    unawaited(reload());
  }
}

class StudentsController extends FilteredController<Student> {
  StudentsController(this._repository);

  final PeopleRepository _repository;

  @override
  Future<PageResult<Student>> fetchPage(PageRequest request) =>
      _repository.students(request, filter: filter.value);
}

class ContactsController extends FilteredController<Contact> {
  ContactsController(this._repository);

  final PeopleRepository _repository;

  @override
  Future<PageResult<Contact>> fetchPage(PageRequest request) =>
      _repository.contacts(request, filter: filter.value);
}

class StaffController extends PagedController<StaffMember> {
  StaffController(this._repository);

  final PeopleRepository _repository;

  @override
  Future<PageResult<StaffMember>> fetchPage(PageRequest request) => _repository.staff(request);
}

/// Attendance and fees on a student's profile. Each part loads on its own, so a role
/// without fees still sees attendance.
class StudentDetailController extends GetxController {
  StudentDetailController(this._people, this._fees, this.student);

  final PeopleRepository _people;
  final FeeRepository _fees;
  final Student student;

  final Rxn<StudentSummary> summary = Rxn();
  final RxList<Invoice> openInvoices = <Invoice>[].obs;

  @override
  void onInit() {
    super.onInit();
    final access = SessionController.to.access.value;
    if (access.canRead(AppModule.enrollments)) unawaited(_loadSummary());
    if (access.canRead(AppModule.finance)) unawaited(loadInvoices());
  }

  Future<void> _loadSummary() async {
    try {
      summary.value = await _people.studentSummary(student.id);
    } on Exception {
      // An optional card: the profile itself is already on screen.
    }
  }

  Future<void> loadInvoices() async {
    try {
      openInvoices.assignAll(await _fees.openInvoicesFor(student.id));
    } on Exception {
      // Same as above.
    }
  }
}
