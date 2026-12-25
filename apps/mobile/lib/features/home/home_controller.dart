import 'dart:async';

import 'package:get/get.dart';

import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import '../../core/utils/both.dart';
import '../../core/utils/format.dart';
import '../attendance/attendance_models.dart';
import '../attendance/attendance_repository.dart';
import '../fees/fee_models.dart';
import '../fees/fee_repository.dart';

/// Today at a glance. Each part follows the person's own permissions.
class HomeController extends GetxController {
  HomeController(this._attendance, this._fees);

  final AttendanceRepository _attendance;
  final FeeRepository _fees;

  final RxList<ClassDay> classes = <ClassDay>[].obs;
  final Rxn<FinanceTotals> totals = Rxn();
  final RxString currency = ''.obs;
  final RxBool loading = false.obs;
  final Rxn<Object> error = Rxn();

  AccessPolicy get _access => SessionController.to.access.value;

  int get marked => classes.fold(0, (sum, c) => sum + c.marked);
  int get present => classes.fold(0, (sum, c) => sum + c.present);
  int get unmarked =>
      classes.fold(0, (sum, c) => sum + (c.info.enrolled - c.marked).clamp(0, 1 << 30));
  int get classesToMark => classes.where((c) => !c.isMarked).length;

  @override
  void onInit() {
    super.onInit();
    unawaited(load());
  }

  Future<void> load() async {
    loading.value = true;
    error.value = null;
    await Future.wait([
      if (_access.canRead(AppModule.attendance) && _access.canRead(AppModule.sessions))
        _part(() async => classes.assignAll(await _attendance.classDays(isoDay(DateTime.now())))),
      if (_access.canRead(AppModule.finance))
        _part(() async {
          final (figures, preferences) = await both(_fees.totals(), _fees.preferences());
          currency.value = preferences.currency;
          totals.value = figures;
        }),
    ]);
    loading.value = false;
  }

  Future<void> _part(Future<void> Function() load) async {
    try {
      await load();
    } on Exception catch (e) {
      error.value = e;
    }
  }
}
