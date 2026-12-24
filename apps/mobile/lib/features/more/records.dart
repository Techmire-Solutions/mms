import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart' show IconData;

import '../../core/network/api_client.dart';
import '../../core/paging/paged_controller.dart';
import '../../core/session/access_policy.dart';
import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import '../../core/utils/labels.dart';

/// One line of a read-only list, plus what its sheet shows when tapped.
class RecordRow {
  const RecordRow({
    required this.title,
    this.detail = '',
    this.status = '',
    this.value = '',
    this.text = '',
    this.fields = const [],
  });

  final String title;
  final String detail;
  final String status;
  final String value;
  final String text;
  final List<(String, String)> fields;
}

/// Modules the phone only reads. They share one list screen; each says where its rows
/// come from and how to show one.
enum RecordKind {
  messages(
    module: AppModule.messaging,
    icon: LucideIcons.messageSquare,
    path: '/api/messaging/history',
    listKey: 'logs',
    limitKey: 'pageSize',
    row: _message,
  ),
  sessions(
    module: AppModule.sessions,
    icon: LucideIcons.school,
    path: '/api/sessions',
    listKey: 'sessions',
    extra: {'view': 'full'},
    row: _session,
  ),
  exams(
    module: AppModule.examinations,
    icon: LucideIcons.clipboardList,
    path: '/api/examinations/exams',
    listKey: 'exams',
    row: _exam,
  ),
  hasanat(
    module: AppModule.hasanat,
    icon: LucideIcons.award,
    path: '/api/hasanat/distributions',
    listKey: 'distributions',
    row: _hasanat,
  );

  const RecordKind({
    required this.module,
    required this.icon,
    required this.path,
    required this.listKey,
    required this.row,
    this.limitKey = 'limit',
    this.extra = const {},
  });

  final AppModule module;
  final IconData icon;
  final String path;
  final String listKey;
  final String limitKey;
  final Map<String, Object?> extra;
  final RecordRow Function(Json json) row;

  String get titleKey => 'records.$name';
}

class RecordsController extends PagedController<RecordRow> {
  RecordsController(this._api, this.kind);

  final ApiClient _api;
  final RecordKind kind;

  @override
  Future<PageResult<RecordRow>> fetchPage(PageRequest request) async => PageResult.fromJson(
    await _api.get(
      kind.path,
      query: {
        ...kind.extra,
        'page': request.page,
        kind.limitKey: request.limit,
        'search': request.search,
      },
    ),
    kind.listKey,
    kind.row,
  );
}

RecordRow _message(Json json) {
  final channel = 'channel.${json.str('channel')}'.tr;
  final body = json.str('body');
  final subject = json.str('subject');
  final sent = formatDayText(json.str('sentAt'), pattern: 'd MMM, h:mm a');
  return RecordRow(
    title: subject.isEmpty ? body : subject,
    detail: '$channel · $sent',
    status: json.str('status'),
    text: body,
    fields: [
      ('records.channel'.tr, channel),
      ('records.sent'.tr, sent),
      ('records.problem'.tr, json.str('errorMessage')),
    ],
  );
}

RecordRow _session(Json json) {
  final dates = [
    formatDayText(json.str('startDate')),
    formatDayText(json.str('endDate')),
  ].where((d) => d.isNotEmpty).join(' – ');
  final classes = json.list('classes');
  return RecordRow(
    title: json.str('name'),
    detail: [
      dates,
      'records.classCount'.trParams({'count': formatCount(classes.length)}),
    ].where((part) => part.isNotEmpty).join(' · '),
    status: json.str('status'),
    fields: [
      for (final item in classes)
        (
          item.str('name'),
          [
            item.str('facultyName'),
            item.str('room'),
            'attendance.studentCount'.trParams({'count': formatCount(item.integer('enrolled'))}),
          ].where((part) => part.isNotEmpty).join('\n'),
        ),
    ],
  );
}

RecordRow _exam(Json json) {
  final date = formatDayText(json.str('date'));
  return RecordRow(
    title: json.str('name'),
    detail: [json.str('subject'), date].where((part) => part.isNotEmpty).join(' · '),
    status: json.str('status'),
    text: json.str('description'),
    fields: [
      ('records.date'.tr, date),
      ('records.totalMarks'.tr, formatCount(json.number('totalMarks'))),
      ('records.passingMarks'.tr, formatCount(json.number('passingMarks'))),
      if (json.integer('duration') > 0)
        (
          'records.duration'.tr,
          'records.minutes'.trParams({'count': formatCount(json.integer('duration'))}),
        ),
    ],
  );
}

RecordRow _hasanat(Json json) {
  final date = formatDayText(json.str('issuedDate'));
  final quantity = json.integer('quantity');
  return RecordRow(
    title: json.str('recipientName'),
    detail: [json.str('denominationName'), date].where((part) => part.isNotEmpty).join(' · '),
    // The snapshot already covers the whole quantity.
    value: 'records.points'.trParams({'count': formatCount(json.integer('pointsSnapshot'))}),
    text: json.str('reason'),
    fields: [
      ('fees.class'.tr, json.str('recipientClass')),
      ('records.card'.tr, json.str('denominationName')),
      ('records.quantity'.tr, formatCount(quantity)),
      ('records.date'.tr, date),
      ('tasks.status'.tr, json.str('status').isEmpty ? '' : statusLabel(json.str('status'))),
    ],
  );
}
