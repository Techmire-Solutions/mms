import 'dart:async';

import 'package:get/get.dart';

import '../../core/utils/format.dart';
import 'attendance_models.dart';
import 'attendance_outbox.dart';
import 'attendance_repository.dart';

/// Classes for one day, split into still to mark and done.
class ClassListController extends GetxController {
  ClassListController(this._repository, this._outbox);

  final AttendanceRepository _repository;
  final AttendanceOutbox _outbox;

  final Rx<DateTime> day = Rx(DateUtilsX.today());
  final RxList<ClassDay> classes = <ClassDay>[].obs;
  final RxBool loading = false.obs;
  final Rxn<Object> error = Rxn();
  int _generation = 0;

  String get date => isoDay(day.value);

  bool isWaiting(ClassDay item) => _outbox.find(item.info.id, date) != null;

  List<ClassDay> get toMark => classes.where((c) => !c.isMarked && !isWaiting(c)).toList();

  List<ClassDay> get done => classes.where((c) => c.isMarked || isWaiting(c)).toList();

  /// The five days ending today, or around an earlier day picked from the calendar.
  List<DateTime> get week {
    final today = DateUtilsX.today();
    final chosen = day.value;
    final end = today.difference(chosen).inDays <= 4 ? today : chosen.add(const Duration(days: 2));
    return [for (var i = 4; i >= 0; i--) DateTime(end.year, end.month, end.day - i)];
  }

  @override
  void onInit() {
    super.onInit();
    unawaited(load());
  }

  void selectDay(DateTime value) {
    day.value = DateTime(value.year, value.month, value.day);
    classes.clear();
    unawaited(load());
  }

  Future<void> load() async {
    final generation = ++_generation;
    loading.value = true;
    error.value = null;
    try {
      final result = await _repository.classDays(date);
      if (generation == _generation) classes.assignAll(result);
    } on Exception catch (e) {
      if (generation == _generation) error.value = e;
    }
    if (generation == _generation) loading.value = false;
  }
}

abstract final class DateUtilsX {
  static DateTime today() {
    final now = DateTime.now();
    return DateTime(now.year, now.month, now.day);
  }
}
