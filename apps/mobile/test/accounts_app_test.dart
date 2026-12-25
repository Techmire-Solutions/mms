import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mms_mobile/app/accounts_app.dart';
import 'package:mms_mobile/core/session/session_controller.dart';
import 'package:mms_mobile/core/storage/key_value_store.dart';
import 'package:mms_mobile/core/utils/json.dart';
import 'package:mms_mobile/features/more/settings_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

import 'support/fake_server.dart';

const _saveRoute = 'PUT /api/accounting/entries/bulk';

Json _voucher(String id, String status, {String? reversal}) => {
  'id': id,
  'date': '2026-12-10',
  'ref': 'JE-$id',
  'description': 'Voucher $id',
  'status': status,
  'created_by': 'Ahmed',
  'updatedAt': 'v1',
  'active_reversal_entry_id': reversal,
  'lines': [
    {'id': 'l1', 'account_id': 'rent', 'debit': 500, 'credit': 0, 'txn_currency': 'PKR'},
    {'id': 'l2', 'account_id': 'cash', 'debit': 0, 'credit': 500, 'txn_currency': 'PKR'},
  ],
};

void main() {
  late FakeServer server;

  setUp(() {
    SharedPreferencesAsyncPlatform.instance = InMemorySharedPreferencesAsync.empty();
    server = FakeServer()
      ..on('GET /api/workspace/public-branding', (_) => ok({'branding': <String, Object?>{}}))
      ..on(
        'POST /api/auth/login',
        (_) => ok({
          'user': {'id': 'u1', 'name': 'Ahmed Khan', 'role': 'books_role'},
        }, headers: signedInCookies),
      )
      ..on('GET /api/notifications', (_) => ok({'notifications': <Object?>[]}))
      ..on(
        'GET /api/accounting/preferences',
        (_) => ok({
          'preferences': {'currency': 'PKR', 'requireNarration': true},
        }),
      )
      ..on(
        'GET /api/accounting/accounts',
        (_) => ok({
          'accounts': [
            {'id': 'cash', 'code': '10100', 'name': 'Cash', 'type': 'Asset', 'subtype': 'Bank'},
            {'id': 'rent', 'code': '60200', 'name': 'Rent', 'type': 'Expense'},
          ],
        }),
      )
      ..on(
        'GET /api/accounting/report-aggregates',
        (_) => ok({
          'revenue': 900,
          'expenses': 500,
          'netSurplus': 400,
          'balanceSheetTrialBalance': [
            {'id': 'cash', 'code': '10100', 'name': 'Cash', 'type': 'Asset', 'balance': 1234},
          ],
        }),
      )
      ..on(
        'GET /api/accounting/entries',
        (_) => ok({
          'entries': [_voucher('d1', 'draft'), _voucher('p1', 'posted')],
          'total': 2,
        }),
      )
      ..on('GET /api/accounting/entries/d1', (_) => ok(_voucher('d1', 'draft')))
      ..on('GET /api/accounting/entries/p1', (_) => ok(_voucher('p1', 'posted')))
      ..on(_saveRoute, (_) => ok({}));
  });

  tearDown(Get.reset);

  Future<void> tapOn(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  Future<void> enter(WidgetTester tester, List<String> permissions, {String? language}) async {
    server.on(
      'GET /api/module-access',
      (_) => ok({
        'modules': {
          'accounting': {'granted': true, 'enabled': true},
        },
        'permissions': permissions,
      }),
    );
    tester.view
      ..devicePixelRatio = 1
      ..physicalSize = const Size(390, 844);
    addTearDown(tester.view.reset);
    await bootstrapAccounts(
      store: MemoryStore(),
      preferences: await SharedPreferencesWithCache.create(
        cacheOptions: const SharedPreferencesWithCacheOptions(),
      ),
      client: server.client,
    );
    await SessionController.to.connect(Uri.parse('https://noor.example.org'));
    await SessionController.to.signIn('a@noor.test', 'secret1');
    await tester.pumpWidget(const MmsAccountsApp());
    await tester.pumpAndSettle();
    if (language == null) return;
    // Finishes with the next frame, which only comes when the test pumps one.
    unawaited(SettingsController.to.setLanguage(language));
    await tester.pumpAndSettle();
  }

  const read = 'accounting.read';
  const write = 'accounting.write';
  const post = 'accounting.post';
  const delete = 'accounting.delete';
  const manage = 'accounting.manage';

  /// What each set of rights may do to a draft and to a posted voucher.
  final levels = <String, ({List<String> rights, bool edit, bool post, bool delete, bool reverse})>{
    'View only': (rights: [read], edit: false, post: false, delete: false, reverse: false),
    'Prepares drafts': (
      rights: [read, write],
      edit: true,
      post: false,
      delete: false,
      reverse: false,
    ),
    'Posts vouchers': (
      rights: [read, write, post, delete],
      edit: true,
      post: true,
      delete: true,
      reverse: false,
    ),
    'Full control': (
      rights: [read, write, post, delete, manage],
      edit: true,
      post: true,
      delete: true,
      reverse: true,
    ),
  };

  for (final MapEntry(key: name, value: level) in levels.entries) {
    testWidgets('$name: shows only the buttons those rights allow', (tester) async {
      Matcher shown(bool yes) => yes ? findsOneWidget : findsNothing;
      await enter(tester, level.rights);
      await tapOn(tester, find.text('Vouchers').last);
      expect(find.byIcon(LucideIcons.plus), shown(level.edit));

      await tapOn(tester, find.text('Voucher d1'));
      expect(find.byIcon(LucideIcons.pencil), shown(level.edit));
      expect(find.byIcon(LucideIcons.trash2), shown(level.delete));
      expect(find.text('Post'), shown(level.post));
      Get.back<void>();
      await tester.pumpAndSettle();

      await tapOn(tester, find.text('Voucher p1'));
      expect(find.byIcon(LucideIcons.pencil), findsNothing);
      expect(find.text('Post'), findsNothing);
      expect(find.text('Reverse'), shown(level.reverse));
      Get.back<void>();
      await tester.pumpAndSettle();

      await tapOn(tester, find.text('More'));
      expect(find.text(name), findsOneWidget);
    });
  }

  testWidgets('a role without the books is told so and sees no figures', (tester) async {
    await enter(tester, ['library.read']);
    expect(find.text('Your role has no access to the accounts'), findsOneWidget);
    expect(find.text('Vouchers'), findsNothing);
    expect(server.requests.where((r) => r.url.path.startsWith('/api/accounting')), isEmpty);
  });

  testWidgets('the chart shows balances once they arrive', (tester) async {
    await enter(tester, [read]);
    await tapOn(tester, find.text('Accounts').last);
    expect(find.textContaining('1,234'), findsOneWidget);
    expect(
      find.textContaining('PKR 0'),
      findsNothing,
      reason: 'an expense has no balance on a day',
    );
  });

  testWidgets('posting sends the voucher back whole, with the version it was read at', (
    tester,
  ) async {
    await enter(tester, [read, write, post]);
    await tapOn(tester, find.text('Vouchers').last);
    await tapOn(tester, find.text('Voucher d1'));
    await tapOn(tester, find.text('Post'));
    expect(server.count(_saveRoute), 0, reason: 'asks first');
    await tapOn(tester, find.text('Post').last);
    expect(server.recordOf(_saveRoute), {..._voucher('d1', 'draft'), 'status': 'posted'});
  });

  testWidgets('money out becomes a balanced pair and keeps its id when sent again', (tester) async {
    await enter(tester, [read, write]);
    server.on(_saveRoute, (_) => refuse(500, 'internal'));
    await tapOn(tester, find.text('Vouchers').last);
    await tapOn(tester, find.byIcon(LucideIcons.plus));
    await tapOn(tester, find.text('Money out'));
    expect(find.text('Post'), findsNothing);

    await tapOn(tester, find.text('Save draft'));
    expect(server.count(_saveRoute), 0, reason: 'the amount and account are missing');

    await tester.enterText(find.byType(TextField).first, '250.50');
    await tapOn(tester, find.text('Choose an account').first);
    await tapOn(tester, find.text('Rent').last);
    await tester.enterText(find.byType(TextField).at(1), 'Repairs');
    await tapOn(tester, find.text('Save draft'));
    final first = server.recordOf(_saveRoute);
    server.on(_saveRoute, (_) => ok({}));
    await tapOn(tester, find.text('Save draft'));
    final second = server.recordOf(_saveRoute);

    expect(server.count(_saveRoute), 2);
    expect(second['id'], first['id']);
    expect(second['status'], 'draft');
    expect(
      [
        for (final line in second.list('lines'))
          (line['account_id'], line['debit'], line['credit']),
      ],
      [('rent', 250.5, 0), ('cash', 0, 250.5)],
    );
  });

  testWidgets('every tab fits a small phone in Urdu', (tester) async {
    await enter(tester, [read, write, post, delete, manage], language: 'ur');
    for (final icon in [LucideIcons.receiptText, LucideIcons.bookOpen, LucideIcons.ellipsis]) {
      await tapOn(tester, find.byIcon(icon).last);
      expect(tester.takeException(), isNull);
    }
  });
}
