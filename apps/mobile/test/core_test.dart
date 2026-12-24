import 'package:flutter_test/flutter_test.dart';
import 'package:mms_mobile/core/config/app_config.dart';
import 'package:mms_mobile/core/i18n/translations.dart';
import 'package:mms_mobile/core/session/access_policy.dart';
import 'package:mms_mobile/core/utils/format.dart';
import 'package:mms_mobile/features/fees/fee_controllers.dart';
import 'package:mms_mobile/features/fees/fee_models.dart';
import 'package:mms_mobile/features/tasks/task_models.dart';

void main() {
  group('workspace address', () {
    String? origin(String input, {bool allowHttp = false}) =>
        parseWorkspaceAddress(input, domain: 'mms.test', allowHttp: allowHttp)?.toString();

    test('accepts a short name, a host and a pasted link', () {
      expect(origin(' Noor-Ul-Huda '), 'https://noor-ul-huda.mms.test');
      expect(origin('noor.example.org'), 'https://noor.example.org');
      expect(origin('https://noor.example.org/login?x=1'), 'https://noor.example.org');
    });

    test('keeps http for debug builds only', () {
      expect(origin('http://noor.mms.test:3000'), 'https://noor.mms.test:3000');
      expect(origin('http://noor.mms.test:3000', allowHttp: true), 'http://noor.mms.test:3000');
    });

    test('refuses what cannot be a host', () {
      for (final bad in ['', '  ', 'two words', '-noor', 'noor@evil.com', 'a:b:c', 'noor:99999']) {
        expect(origin(bad), isNull, reason: bad);
      }
    });
  });

  group('money typed by hand', () {
    test('reads Latin, Arabic and Persian digits into minor units', () {
      expect(parseMinorUnits('1,250.5'), 125050);
      expect(parseMinorUnits('٢٥٠'), 25000);
      expect(parseMinorUnits('۲۵۰٫۵۰'), 25050);
    });

    test('refuses zero, negatives, words and a third decimal', () {
      for (final bad in ['', '0', '0.00', '-5', 'abc', '1.234', '1.2.3']) {
        expect(parseMinorUnits(bad), isNull, reason: bad);
      }
    });

    test('goes back to the amount the server expects', () {
      expect(fromMinorUnits(125050), 1250.5);
      expect(fromMinorUnits(25000), 25000 ~/ 100);
    });
  });

  group('invoice balance', () {
    Invoice invoice(Map<String, dynamic> json) => Invoice.fromJson(json, 'PKR');

    test('adds late fees and takes off credits and payments without drift', () {
      final value = invoice({
        'status': 'partial',
        'finalAmt': 100.1,
        'lateFeeAmt': 0.2,
        'creditedAmt': 10,
        'paidAmt': 40.3,
      });
      expect(value.balanceMinor, 5000);
    });

    test('owes nothing once paid, cancelled or overpaid', () {
      expect(invoice({'status': 'paid', 'finalAmt': 100}).balanceMinor, 0);
      expect(invoice({'status': 'cancelled', 'finalAmt': 100}).balanceMinor, 0);
      expect(invoice({'status': 'partial', 'finalAmt': 100, 'paidAmt': 120}).balanceMinor, 0);
    });
  });

  test('payment ids are unique', () {
    expect({for (var i = 0; i < 200; i++) newPaymentId()}, hasLength(200));
  });

  group('access', () {
    AccessPolicy policy(String role, {Set<String>? modules, RoleMatrix custom = const {}}) =>
        AccessPolicy(
          role: role,
          customRoles: custom,
          modules: modules ?? {for (final m in AppModule.values) m.gate},
        );

    test('needs both the module switch and the role permission', () {
      expect(policy('teacher').canWrite(AppModule.attendance), isTrue);
      expect(policy('teacher', modules: {}).canRead(AppModule.attendance), isFalse);
      expect(policy('teacher').canRead(AppModule.finance), isFalse);
      expect(policy('auditor').canWrite(AppModule.finance), isFalse);
    });

    test('an admin is still limited to the modules that are switched on', () {
      expect(policy('super_admin').canWrite(AppModule.finance), isTrue);
      expect(policy('super_admin', modules: {'tasks'}).canRead(AppModule.finance), isFalse);
    });

    test('a role table saved by the workspace replaces the default one', () {
      final custom = parseRoles([
        {
          'id': 'Teacher',
          'permissions': {
            'finance': ['read'],
          },
        },
      ]);
      expect(policy('teacher', custom: custom).canRead(AppModule.finance), isTrue);
      expect(policy('teacher', custom: custom).canRead(AppModule.attendance), isFalse);
    });

    test('an unknown role opens nothing', () {
      final unknown = policy('visitor');
      expect(AppModule.values.where(unknown.canRead), isEmpty);
    });

    test('survives being saved on the phone', () {
      final saved = AccessPolicy.fromJson(policy('teacher', modules: {'attendance'}).toJson());
      expect(saved.canWrite(AppModule.attendance), isTrue);
      expect(saved.canRead(AppModule.students), isFalse);
    });

    test('a module counts only when granted and enabled', () {
      expect(
        parseModules({
          'modules': {
            'finance': {'granted': true, 'enabled': false},
            'tasks': {'granted': true, 'enabled': true},
            'hasanat': {'granted': false, 'enabled': true},
          },
        }),
        {'tasks'},
      );
    });
  });

  test('a task reaches done only through moves the server allows', () {
    for (final status in ['todo', 'in_progress', 'in_review', 'blocked']) {
      var task = TaskItem.fromJson({'status': status});
      for (final step in task.pathToDone) {
        expect(task.nextStatuses, contains(step), reason: '$status to $step');
        task = TaskItem.fromJson({'status': step});
      }
      expect(task.status, 'completed');
    }
  });

  group('translations', () {
    final english = appTranslations['en']!;
    final slots = RegExp('@[a-z]+');

    for (final MapEntry(key: code, value: strings) in appTranslations.entries) {
      test('$code has every key, with the same slots', () {
        expect(strings.keys.toSet(), english.keys.toSet());
        for (final key in english.keys) {
          expect(strings[key], isNotEmpty, reason: key);
          expect(
            slots.allMatches(strings[key]!).map((m) => m[0]).toSet(),
            slots.allMatches(english[key]!).map((m) => m[0]).toSet(),
            reason: '$code $key',
          );
        }
      });
    }
  });
}
