import '../../core/utils/json.dart';

enum AccountType {
  asset('Asset', 'Current Asset', debitNormal: true),
  liability('Liability', 'Current Liability', debitNormal: false),
  equity('Equity', 'Equity', debitNormal: false),
  revenue('Revenue', 'Operating Revenue', debitNormal: false),
  expense('Expense', 'Operating Expense', debitNormal: true);

  const AccountType(this.wire, this.firstGroup, {required this.debitNormal});

  final String wire;

  /// Group for the first account of this kind, from `ACCOUNT_SUBTYPES` in `@mms/contracts`.
  final String firstGroup;

  /// Balances of these grow with debits.
  final bool debitNormal;

  /// Turns debits minus credits into the figure people expect for this kind of account.
  num natural(num debitMinusCredit) => debitNormal ? debitMinusCredit : -debitMinusCredit;

  static AccountType parse(String value) =>
      values.firstWhere((t) => t.wire == value, orElse: () => asset);
}

class Account {
  Account(this.raw)
    : id = raw.str('id'),
      code = raw.str('code'),
      name = raw.str('name'),
      type = AccountType.parse(raw.str('type')),
      subtype = raw.str('subtype'),
      description = raw.str('description'),
      isActive = raw['isActive'] != false,
      parentId = raw.str('parentId'),
      currency = raw.str('accountCurrency');

  /// As the server sent it. Sent back whole on a change, so nothing this app does not show
  /// is lost.
  final Json raw;

  final String id;
  final String code;
  final String name;
  final AccountType type;
  final String subtype;
  final String description;
  final bool isActive;
  final String parentId;

  /// Empty unless the account only takes one currency.
  final String currency;

  static final RegExp _notMoney = RegExp(
    'receiv|prepaid|accumulated|contra|deposit|advance|equipment|building|furniture|vehicle|land',
    caseSensitive: false,
  );

  /// Money in hand or in the bank. The chart has no field for it, so this follows the same
  /// signs as the web app: the subtype, the name, or a code in the 10 range.
  bool get isMoney {
    if (type != AccountType.asset) return false;
    final words = '$name $subtype';
    if (_notMoney.hasMatch(words)) return false;
    return code.startsWith('10') || RegExp('cash|bank', caseSensitive: false).hasMatch(words);
  }

  bool matches(String search) {
    final word = search.trim().toLowerCase();
    return word.isEmpty || name.toLowerCase().contains(word) || code.toLowerCase().contains(word);
  }
}

/// The whole chart of accounts, in code order.
class Chart {
  Chart(Iterable<Account> source)
    : accounts = source.toList()..sort((a, b) => a.code.compareTo(b.code)) {
    for (final account in accounts) {
      _byId[account.id] = account;
      if (account.isActive && account.parentId.isNotEmpty) _summaries.add(account.parentId);
    }
  }

  static final empty = Chart(const []);

  final List<Account> accounts;
  final Map<String, Account> _byId = {};
  final Set<String> _summaries = {};

  Account? operator [](String id) => _byId[id];

  /// A heading that only adds up the accounts under it.
  bool isSummary(Account account) => _summaries.contains(account.id);

  /// Accounts a voucher line may use here. Ones locked to a foreign currency need exchange
  /// rates, which stay on the web.
  List<Account> postable(String currency) => [
    for (final a in accounts)
      if (a.isActive && !isSummary(a) && (a.currency.isEmpty || a.currency == currency)) a,
  ];
}

class JournalTemplate {
  const JournalTemplate({required this.name, required this.debitId, required this.creditId});

  factory JournalTemplate.fromJson(Json json) => JournalTemplate(
    name: json.str('name'),
    debitId: json.str('debitAccountId'),
    creditId: json.str('creditAccountId'),
  );

  final String name;
  final String debitId;
  final String creditId;
}

class BookPreferences {
  const BookPreferences({
    required this.currency,
    required this.needsDescription,
    required this.templates,
  });

  factory BookPreferences.fromJson(Json json) => BookPreferences(
    currency: json.str('currency'),
    needsDescription: json['requireNarration'] != false,
    templates: json.list('journalTemplates').map(JournalTemplate.fromJson).toList(),
  );

  final String currency;
  final bool needsDescription;
  final List<JournalTemplate> templates;
}
