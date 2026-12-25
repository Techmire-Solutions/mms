import 'dart:async';

import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/network/api_exception.dart';
import '../../core/paging/paged_controller.dart';
import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import '../../core/widgets/app_overlays.dart';
import 'accounting_level.dart';
import 'accounting_repository.dart';
import 'books_controller.dart';
import 'report_models.dart';

enum ReportKind {
  income(LucideIcons.trendingUp),
  position(LucideIcons.scale, onOneDay: true),
  trial(LucideIcons.listChecks),
  cashFlow(LucideIcons.arrowLeftRight),
  aging(LucideIcons.clock, onOneDay: true);

  const ReportKind(this.icon, {this.onOneDay = false});

  final IconData icon;

  /// Shows how things stood at the end of a day, not what happened between two.
  final bool onOneDay;

  String get title => 'books.report.$name'.tr;
}

enum SpanChoice { month, lastMonth, year, custom }

/// Works out the dates behind the filter chips on reports and ledgers.
class SpanPicker {
  SpanPicker(this._repository);

  final AccountingRepository _repository;

  DateTime get _today => DateUtils.dateOnly(DateTime.now());

  /// Null when the person closed the calendar without choosing.
  Future<DateSpan?> resolve(SpanChoice choice, {required bool oneDay, DateSpan? current}) async {
    final today = _today;
    switch (choice) {
      case SpanChoice.month:
        return (from: DateTime(today.year, today.month), to: today);
      case SpanChoice.lastMonth:
        return (
          from: DateTime(today.year, today.month - 1),
          to: DateTime(today.year, today.month, 0),
        );
      case SpanChoice.year:
        return (from: await _yearStart(today), to: today);
      case SpanChoice.custom when oneDay:
        final day = await pickDay(initial: current?.to ?? today);
        return day == null ? null : (from: day, to: day);
      case SpanChoice.custom:
        final days = await pickDays(
          initial: current == null ? null : DateTimeRange(start: current.from, end: current.to),
        );
        return days == null ? null : (from: days.start, to: days.end);
    }
  }

  /// The madrasa's own financial year, or the calendar year when none covers today.
  Future<DateTime> _yearStart(DateTime today) async {
    final day = isoDay(today);
    final year = (await _repository.fiscalYears()).firstWhereOrNull((y) => y.covers(day));
    return parseDate(year?.startDate ?? '') ?? DateTime(today.year);
  }
}

class ReportController extends GetxController {
  ReportController(this.books, this.kind) : _picker = SpanPicker(books.repository);

  final BooksController books;
  final ReportKind kind;
  final SpanPicker _picker;

  final Rx<SpanChoice> choice = Rx(SpanChoice.month);
  final Rxn<DateSpan> span = Rxn();
  final Rxn<BookFigures> figures = Rxn();
  final RxBool loading = true.obs;
  final Rxn<Object> error = Rxn();
  int _generation = 0;

  @override
  void onInit() {
    super.onInit();
    unawaited(choose(SpanChoice.month));
  }

  Future<void> choose(SpanChoice value) async {
    try {
      final found = await _picker.resolve(value, oneDay: kind.onOneDay, current: span.value);
      if (found == null) return;
      span.value = found;
      choice.value = value;
    } on Exception catch (e) {
      error.value = e;
      return;
    }
    await load();
  }

  Future<void> load() async {
    final dates = span.value;
    if (dates == null) return choose(choice.value);
    final generation = ++_generation;
    loading.value = true;
    error.value = null;
    try {
      await books.ready();
      final found = await books.repository.figures(dates);
      // A slower answer for dates chosen earlier must not replace this one.
      if (generation == _generation) figures.value = found;
    } on Exception catch (e) {
      if (generation == _generation) error.value = e;
    }
    if (generation == _generation) loading.value = false;
  }
}

class AgingController extends PagedController<AgingRow> {
  AgingController(this.books);

  final BooksController books;
  final Rx<DateTime> day = Rx(DateUtils.dateOnly(DateTime.now()));
  final RxMap<String, num> totals = <String, num>{}.obs;
  final RxNum owed = RxNum(0);

  Future<void> pick() async {
    final picked = await pickDay(initial: day.value);
    if (picked == null) return;
    day.value = picked;
    await reload();
  }

  @override
  Future<PageResult<AgingRow>> fetchPage(PageRequest request) async {
    await books.ready();
    final json = await books.repository.aging(request, day.value);
    totals.assignAll(agingBuckets(json.object('totals')));
    owed.value = json.object('totals').number('total');
    return PageResult(
      items: json.list('rows').map(AgingRow.new).toList(),
      total: json.integer('totalStudents'),
      hasMore: json.flag('hasMore'),
    );
  }
}

/// Financial years and their months, which a controller closes one by one.
class PeriodsController extends GetxController {
  PeriodsController(this._books);

  final BooksController _books;

  final RxList<FiscalYear> years = <FiscalYear>[].obs;
  final Rxn<FiscalYear> year = Rxn();
  final RxList<PostingPeriod> periods = <PostingPeriod>[].obs;
  final RxBool loading = true.obs;
  final RxString changing = ''.obs;
  final Rxn<Object> error = Rxn();

  bool get canChange => _books.access.controlsBooks && !(year.value?.isClosed ?? true);

  @override
  void onInit() {
    super.onInit();
    unawaited(load());
  }

  Future<void> show(FiscalYear value) {
    year.value = value;
    periods.clear();
    return load();
  }

  Future<void> load() async {
    loading.value = true;
    error.value = null;
    try {
      final found = await _books.repository.fiscalYears();
      years.assignAll(found);
      final today = isoDay(DateTime.now());
      final wanted = year.value?.id;
      final shown =
          found.firstWhereOrNull((y) => wanted == null ? y.covers(today) : y.id == wanted) ??
          found.firstOrNull;
      year.value = shown;
      if (shown != null) {
        final months = await _books.repository.periods(shown.id);
        if (year.value?.id == shown.id) periods.assignAll(months);
      }
    } on Exception catch (e) {
      error.value = e;
    }
    loading.value = false;
  }

  Future<Object?> setOpen(PostingPeriod period, {required bool open}) async {
    if (changing.value.isNotEmpty) return const NetworkException();
    changing.value = period.id;
    Object? failure;
    try {
      await _books.repository.setPeriodOpen(period.id, open: open);
    } on Exception catch (e) {
      failure = e;
    }
    await load();
    changing.value = '';
    return failure;
  }
}
