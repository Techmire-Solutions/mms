import '../../core/utils/format.dart';
import '../../core/utils/json.dart';

class FinancePreferences {
  const FinancePreferences({
    required this.currency,
    required this.methods,
    required this.allowPartial,
  });

  factory FinancePreferences.fromJson(Json json) {
    final methods = json.strings('paymentMethods');
    return FinancePreferences(
      currency: json.str('currency'),
      methods: methods.isEmpty ? const ['Cash'] : methods,
      allowPartial: json['allowPartialPayment'] != false,
    );
  }

  final String currency;
  final List<String> methods;
  final bool allowPartial;
}

class Invoice {
  const Invoice({
    required this.id,
    required this.number,
    required this.studentId,
    required this.studentName,
    required this.className,
    required this.status,
    required this.dueDate,
    required this.period,
    required this.baseFee,
    required this.discount,
    required this.finalAmount,
    required this.lateFee,
    required this.credited,
    required this.paid,
    required this.currency,
  });

  factory Invoice.fromJson(Json json, String currency) => Invoice(
    id: json.str('id'),
    number: json.str('invoiceNumber'),
    studentId: json.str('studentId'),
    studentName: json.str('studentName'),
    className: json.str('class'),
    status: json.str('status'),
    dueDate: json.str('dueDate'),
    period: json.str('billingPeriod'),
    baseFee: json.number('baseFee'),
    discount: json.number('discountAmt'),
    finalAmount: json.number('finalAmt'),
    lateFee: json.number('lateFeeAmt'),
    credited: json.number('creditedAmt'),
    paid: json.number('paidAmt'),
    currency: currency,
  );

  final String id;
  final String number;
  final String studentId;
  final String studentName;
  final String className;
  final String status;
  final String dueDate;
  final String period;
  final num baseFee;
  final num discount;
  final num finalAmount;
  final num lateFee;
  final num credited;
  final num paid;
  final String currency;

  bool get isClosed => status == 'paid' || status == 'cancelled';

  /// What is still owed, in minor units so sums never drift. Same rule as the server's
  /// open balance.
  int get balanceMinor {
    if (isClosed) return 0;
    final open =
        toMinorUnits(finalAmount) +
        toMinorUnits(lateFee) -
        toMinorUnits(credited) -
        toMinorUnits(paid);
    return open > 0 ? open : 0;
  }

  String get balanceText => money(fromMinorUnits(balanceMinor));

  String money(num amount) => formatMoney(amount, currency);
}

class FinanceTotals {
  const FinanceTotals({
    required this.outstanding,
    required this.overdueCount,
    required this.collectedThisMonth,
  });

  factory FinanceTotals.fromJson(Json json) => FinanceTotals(
    outstanding: json.number('outstandingBalance'),
    overdueCount: json.integer('overdue'),
    collectedThisMonth: json.number('collectedThisMonth'),
  );

  final num outstanding;
  final int overdueCount;
  final num collectedThisMonth;
}
