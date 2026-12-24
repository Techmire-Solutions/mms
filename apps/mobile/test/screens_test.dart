import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mms_mobile/app/app.dart';
import 'package:mms_mobile/app/bootstrap.dart';
import 'package:mms_mobile/core/session/session_controller.dart';
import 'package:mms_mobile/core/storage/key_value_store.dart';
import 'package:mms_mobile/features/more/settings_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

import 'support/fake_server.dart';

void main() {
  late FakeServer server;

  setUp(() {
    SharedPreferencesAsyncPlatform.instance = InMemorySharedPreferencesAsync.empty();
    server = FakeServer()
      ..on(
        'GET /api/workspace/public-branding',
        (_) => ok({
          'branding': {'madrasaName': 'Noor ul Huda'},
        }),
      )
      ..on(
        'POST /api/auth/login',
        (_) => ok({
          'user': {'id': 'u1', 'name': 'Ahmed Khan', 'role': 'accountant'},
        }, headers: signedInCookies),
      )
      ..on('POST /api/auth/logout', (_) => ok({}))
      ..on(
        'GET /api/module-access',
        (_) => ok({
          'modules': {
            for (final id in ['finance', 'students', 'attendance', 'sessions'])
              id: {'granted': true, 'enabled': true},
          },
        }),
      )
      ..on('GET /api/users/config/composed', (_) => ok({}))
      ..on(
        'GET /api/finance/metrics',
        (_) => ok({
          'metrics': {'outstandingBalance': 5000, 'overdue': 1, 'collectedThisMonth': 250},
        }),
      )
      ..on(
        'GET /api/finance/preferences',
        (_) => ok({
          'preferences': {
            'currency': 'PKR',
            'paymentMethods': ['Cash'],
          },
        }),
      )
      ..on('GET /api/notifications', (_) => ok({'notifications': <Object?>[]}))
      ..on(
        'GET /api/finance/invoices',
        (_) => ok({
          'invoices': [
            {
              'id': 'i1',
              'studentName': 'Bilal',
              'finalAmt': 5000,
              'status': 'pending',
              'invoiceNumber': 'INV-1',
            },
          ],
          'total': 1,
        }),
      )
      ..on('POST /api/finance/payments', (_) => ok({}));
  });

  tearDown(Get.reset);

  Future<void> open(WidgetTester tester) async {
    tester.view
      ..devicePixelRatio = 1
      ..physicalSize = const Size(390, 844);
    addTearDown(tester.view.reset);
    await bootstrap(
      store: MemoryStore(),
      preferences: await SharedPreferencesWithCache.create(
        cacheOptions: const SharedPreferencesWithCacheOptions(),
      ),
      client: server.client,
    );
    await tester.pumpWidget(const MmsApp());
    await tester.pumpAndSettle();
  }

  Future<void> signIn(WidgetTester tester) async {
    await open(tester);
    await tester.enterText(find.byType(TextField), 'noor');
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'a@noor.test');
    await tester.enterText(find.byType(TextField).last, 'secret1');
    await tester.tap(find.text('Sign in').last);
    await tester.pumpAndSettle();
  }

  Future<void> openPayment(WidgetTester tester) async {
    await signIn(tester);
    await tester.tap(find.text('Fees'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Bilal'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Collect payment'));
    await tester.pumpAndSettle();
  }

  testWidgets('shows only the tabs a role may open', (tester) async {
    await signIn(tester);
    expect(find.textContaining('Ahmed'), findsOneWidget);
    expect(find.text('Fees'), findsOneWidget);
    expect(find.text('People'), findsOneWidget);
    expect(find.text('Attendance'), findsNothing, reason: 'accountants do not mark classes');
  });

  testWidgets('wrong password stays on the form with one sentence', (tester) async {
    server.on('POST /api/auth/login', (_) => refuse(401, 'invalid_credentials'));
    await signIn(tester);
    expect(find.text('The email or password is not right.'), findsOneWidget);
  });

  testWidgets('a two-step account is asked for its code', (tester) async {
    server.on('POST /api/auth/login', (_) => ok({'requires2FA': true, 'challengeId': 'c1'}));
    await signIn(tester);
    expect(find.text('Enter the code'), findsOneWidget);
    expect(SessionController.to.isSignedIn, isFalse);
  });

  testWidgets('a payment tried again after a lost answer keeps its id', (tester) async {
    await openPayment(tester);
    await tester.enterText(find.byType(TextField).first, '6000');
    await tester.tap(find.text('Record payment'));
    await tester.pumpAndSettle();
    expect(find.textContaining('more than the balance'), findsOneWidget);
    expect(server.count('POST /api/finance/payments'), 0);

    await tester.enterText(find.byType(TextField).first, '1500.50');
    server.offline = true;
    await tester.tap(find.text('Record payment'));
    await tester.pumpAndSettle();
    expect(find.text('The payment was not recorded'), findsOneWidget);
    final first = server.bodyOf('POST /api/finance/payments');

    server.offline = false;
    await tester.tap(find.text('Record payment'));
    await tester.pumpAndSettle();
    final second = server.bodyOf('POST /api/finance/payments');
    expect(second['id'], first['id']);
    expect(second['amount'], 1500.5);
    expect(second['method'], 'Cash');
    expect(find.text('INV-1', findRichText: true), findsNothing);
    expect(find.text('Record payment'), findsNothing);
  });

  testWidgets('the back arrow asks before dropping what was typed', (tester) async {
    await openPayment(tester);
    await tester.enterText(find.byType(TextField).last, 'Paid by uncle');
    await tester.pump();
    await tester.tap(find.byTooltip('Back'));
    await tester.pumpAndSettle();
    expect(find.text('Leave without saving?'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(find.text('Paid by uncle'), findsOneWidget);

    await tester.tap(find.byTooltip('Back'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Leave'));
    await tester.pumpAndSettle();
    expect(find.text('Paid by uncle'), findsNothing);
    expect(find.text('Collect payment'), findsOneWidget);
  });

  testWidgets('changing the language redraws screens that are already open', (tester) async {
    await signIn(tester);
    // Finishes only once the next frame is drawn, which pumping below does.
    unawaited(SettingsController.to.setLanguage('ur'));
    await tester.pump();
    await tester.pumpAndSettle();
    expect(find.text('فیس'), findsOneWidget);
    expect(find.text('Fees'), findsNothing);
    expect(Directionality.of(tester.element(find.text('فیس'))), TextDirection.rtl);
  });

  testWidgets('returns to sign-in when the server ends the session', (tester) async {
    await signIn(tester);
    server.on('GET /api/finance/invoices', (_) => refuse(401, 'session_revoked'));
    await tester.tap(find.text('Fees'));
    await tester.pumpAndSettle();
    expect(find.text('Forgot password?'), findsOneWidget);
    expect(find.text('You were signed out. Sign in again.'), findsOneWidget);
  });
}
