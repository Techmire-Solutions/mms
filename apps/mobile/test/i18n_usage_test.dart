import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mms_mobile/core/i18n/translations.dart';
import 'package:mms_mobile/core/session/default_roles.dart';
import 'package:mms_mobile/features/accounting/account_models.dart';
import 'package:mms_mobile/features/accounting/accounting_level.dart';
import 'package:mms_mobile/features/accounting/accounts_shell.dart';
import 'package:mms_mobile/features/accounting/report_controllers.dart';
import 'package:mms_mobile/features/accounting/report_models.dart';
import 'package:mms_mobile/features/accounting/voucher_models.dart';
import 'package:mms_mobile/features/attendance/attendance_models.dart';
import 'package:mms_mobile/features/fees/fee_repository.dart';
import 'package:mms_mobile/features/more/records.dart';
import 'package:mms_mobile/features/people/people_controllers.dart';
import 'package:mms_mobile/features/shell/shell_view.dart';
import 'package:mms_mobile/features/tasks/task_models.dart';
import 'package:mms_mobile/features/tasks/task_repository.dart';

void main() {
  final keys = appTranslations['en']!.keys.toSet();

  test('every key written in the code exists', () {
    final prefixes = keys.map((k) => k.split('.').first).toSet().join('|');
    final literal = RegExp("'((?:$prefixes)\\.[A-Za-z0-9_.]+)'");
    final missing = <String>{};
    for (final file in Directory('lib').listSync(recursive: true).whereType<File>()) {
      if (!file.path.endsWith('.dart') || file.path.contains('/i18n/')) continue;
      for (final match in literal.allMatches(file.readAsStringSync())) {
        if (!match[1]!.endsWith('.dart') && !keys.contains(match[1])) {
          missing.add('${file.path}: ${match[1]}');
        }
      }
    }
    expect(missing, isEmpty);
  });

  test('keys built from a value exist', () {
    final built = [
      for (final s in AttendanceStatus.values) ...[s.labelKey, s.letterKey],
      for (final f in FeeFilter.values) 'fees.${f.name}',
      for (final f in TaskFilter.values) 'tasks.${f.name}',
      for (final p in TaskPriority.values) 'priority.${p.name}',
      for (final t in PeopleTab.values) 'people.${t.name}',
      for (final t in ShellTab.values) t.labelKey,
      for (final k in RecordKind.values) k.titleKey,
      for (final r in defaultRoles.keys) 'role.$r',
      for (final f in ['all', 'active', 'new', 'graduated', 'whatsapp', 'recent', 'missingInfo'])
        'filter.$f',
      for (final m in ['system', 'light', 'dark']) 'settings.theme.$m',
      for (final t in AccountsTab.values) t.labelKey,
      for (final l in AccountingLevel.values) 'level.${l.name}',
      for (final k in ReportKind.values) 'books.report.${k.name}',
      for (final t in AccountType.values) ...['books.type.${t.name}', 'books.types.${t.name}'],
      for (final k in VoucherKind.values)
        if (k != VoucherKind.template) 'books.kind.${k.name}',
      for (final f in VoucherFilter.values)
        if (f.status != null) 'books.filter.${f.name}',
      for (final c in SpanChoice.values) ...[
        'books.span.${c.name}',
        if (c != SpanChoice.year) 'books.day.${c.name}',
      ],
      for (final c in ['operating', 'investing', 'financing']) 'books.cash.$c',
      for (final b in agingBuckets(const {}).keys) 'books.late.$b',
      for (final s in ['draft', 'posted', 'reversed', 'open', 'closed']) 'status.$s',
      for (final s in ['todo', 'in_progress', 'in_review', 'blocked', 'completed', 'cancelled'])
        'status.$s',
    ];
    expect(built.where((k) => !keys.contains(k)), isEmpty);
  });
}
