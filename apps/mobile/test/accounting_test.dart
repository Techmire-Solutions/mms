import 'package:flutter_test/flutter_test.dart';
import 'package:mms_mobile/core/network/api_client.dart';
import 'package:mms_mobile/core/network/api_exception.dart';
import 'package:mms_mobile/core/session/access_policy.dart';
import 'package:mms_mobile/core/storage/key_value_store.dart';
import 'package:mms_mobile/core/utils/both.dart';
import 'package:mms_mobile/core/utils/json.dart';
import 'package:mms_mobile/features/accounting/account_models.dart';
import 'package:mms_mobile/features/accounting/accounting_level.dart';
import 'package:mms_mobile/features/accounting/accounting_repository.dart';
import 'package:mms_mobile/features/accounting/report_models.dart';
import 'package:mms_mobile/features/accounting/voucher_draft.dart';
import 'package:mms_mobile/features/accounting/voucher_models.dart';

import 'support/fake_server.dart';

const _on = {'accounting', 'finance'};

Account _account(String id, String code, String type, {Json more = const {}}) =>
    Account({'id': id, 'code': code, 'name': id, 'type': type, ...more});

void main() {
  group('user levels', () {
    AccessPolicy policy(String role, {Set<String>? permissions}) =>
        AccessPolicy(role: role, customRoles: const {}, modules: _on, permissions: permissions);

    test('follow the rights the server sends for a role made by the madrasa', () {
      AccountingLevel level(Set<String> rights) =>
          AccountingLevel.of(policy('accounts_clerk', permissions: rights));
      expect(level({}), AccountingLevel.none);
      expect(level({'accounting.read'}), AccountingLevel.viewer);
      expect(level({'accounting.read', 'accounting.write'}), AccountingLevel.preparer);
      expect(
        level({'accounting.read', 'accounting.write', 'accounting.post'}),
        AccountingLevel.poster,
      );
      expect(level({'accounting.read', 'accounting.manage'}), AccountingLevel.controller);
    });

    test('fall back to the built-in roles on a server that sends no rights', () {
      expect(AccountingLevel.of(policy('super_admin')), AccountingLevel.controller);
      expect(AccountingLevel.of(policy('accountant')), AccountingLevel.poster);
      expect(AccountingLevel.of(policy('principal')), AccountingLevel.viewer);
      expect(AccountingLevel.of(policy('librarian')), AccountingLevel.none);
    });

    test('posting also needs the right to save', () {
      final access = policy('odd', permissions: {'accounting.read', 'accounting.post'});
      expect(access.postsVouchers, isFalse);
    });

    test('end where the module is switched off', () {
      const access = AccessPolicy(role: 'super_admin', customRoles: {}, modules: {'finance'});
      expect(AccountingLevel.of(access), AccountingLevel.none);
    });
  });

  group('chart', () {
    final chart = Chart([
      _account('petty', '10200', 'Asset'),
      _account('assets', '10000', 'Asset'),
      _account('till', '10100', 'Asset', more: {'parentId': 'assets'}),
      _account('usd', '10300', 'Asset', more: {'accountCurrency': 'USD'}),
      _account('old', '60100', 'Expense', more: {'isActive': false}),
    ]);

    test('offers only accounts a voucher may use', () {
      expect(chart.postable('PKR').map((a) => a.id), ['till', 'petty']);
    });

    test('knows cash from other assets', () {
      expect(_account('Cash', '19999', 'Asset').isMoney, isTrue);
      expect(_account('Prepaid rent', '10900', 'Asset').isMoney, isFalse);
      expect(_account('Cash sales', '40000', 'Revenue').isMoney, isFalse);
    });
  });

  group('voucher draft', () {
    TestWidgetsFlutterBinding.ensureInitialized();
    final chart = Chart([_account('cash', '10100', 'Asset'), _account('rent', '60200', 'Expense')]);

    VoucherDraft draft(VoucherKind kind) {
      final made = VoucherDraft(kind: kind, chart: chart, currency: 'PKR');
      addTearDown(made.dispose);
      return made;
    }

    test('money in debits cash, money out credits it', () {
      expect(draft(VoucherKind.moneyIn).into, 'cash');
      expect(draft(VoucherKind.moneyOut).from, 'cash');
    });

    test('refuses the same account on both sides', () {
      final transfer = draft(VoucherKind.transfer)
        ..into = 'cash'
        ..amount.text = '5';
      expect(transfer.problems(post: false).keys, ['from']);
    });

    test('an unbalanced journal can be kept as a draft but not posted', () {
      final journal = draft(VoucherKind.journal)
        ..lines = [
          const DraftLine(id: '1', accountId: 'rent', debit: 1010),
          const DraftLine(id: '2', accountId: 'cash', credit: 1000),
        ];
      expect(journal.problems(post: false), isEmpty);
      expect(journal.problems(post: true).keys, ['lines']);
    });
  });

  test('balance compares in the smallest unit, not in fractions', () {
    final voucher = Voucher({
      'lines': [
        {'debit': 0.1},
        {'debit': 0.2},
        {'credit': 0.3},
      ],
    });
    expect(voucher.isBalanced, isTrue);
  });

  test('vouchers made by other parts of MMS are not reversed here', () {
    Voucher made(String source) => Voucher({'status': 'posted', 'source_type': source});
    expect(made('').canBeReversed, isTrue);
    expect(made('payment').canBeReversed, isFalse);
  });

  test('the balance sheet names the result that no equity account holds yet', () {
    final figures = BookFigures({
      'equity': 2911549.5,
      'balanceSheetTrialBalance': [
        {'id': 'c', 'type': 'Equity', 'balance': 2500000},
        {'id': 'b', 'type': 'Asset', 'balance': 2911549.5},
      ],
    });
    expect(figures.openResult, 411549.5);
  });

  group('saving a voucher', () {
    late FakeServer server;
    late AccountingRepository repository;
    final record = <String, Object?>{
      'id': 'v1',
      'date': '2026-12-10',
      'description': 'Rent',
      'status': 'posted',
      'updatedAt': 'v1',
      'lines': [
        {'debit': 5},
        {'credit': 5},
      ],
    };

    setUp(() {
      server = FakeServer();
      repository = AccountingRepository(
        ApiClient(store: MemoryStore(), client: server.client)
          ..origin = Uri.parse('https://noor.example.org'),
      );
    });

    void refusePosted() => server.on(
      'PUT /api/accounting/entries/bulk',
      (_) => (
        status: 422,
        body: {'type': 'validation_error', 'code': 'accounting.voucher.posted'},
        headers: const {},
      ),
    );

    test('counts as done when an earlier try with a lost answer got through', () async {
      refusePosted();
      server.on('GET /api/accounting/entries/v1', (_) => ok({...record, 'updatedAt': 'v2'}));
      await expectLater(repository.saveVoucher(record), completes);
    });

    test('fails when the posted voucher is not the one being saved', () async {
      refusePosted();
      server.on(
        'GET /api/accounting/entries/v1',
        (_) => ok({...record, 'updatedAt': 'v2', 'description': 'Someone else'}),
      );
      await expectLater(repository.saveVoucher(record), throwsA(isA<ApiException>()));
    });

    test('fails without a signal', () async {
      server.offline = true;
      await expectLater(repository.saveVoucher(record), throwsA(isA<NetworkException>()));
    });
  });

  test('two requests that fail together still throw an ordinary exception', () async {
    Future<int> fail() async => throw const NetworkException();
    await expectLater(both(fail(), fail()), throwsA(isA<NetworkException>()));
  });
}
