import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mms_mobile/core/i18n/translations.dart';
import 'package:mms_mobile/core/session/default_roles.dart';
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
      for (final s in ['todo', 'in_progress', 'in_review', 'blocked', 'completed', 'cancelled'])
        'status.$s',
    ];
    expect(built.where((k) => !keys.contains(k)), isEmpty);
  });
}
