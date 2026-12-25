import 'package:get/get.dart';

import '../core/network/api_client.dart';
import '../core/session/session_controller.dart';
import '../features/accounting/account_controllers.dart';
import '../features/accounting/account_form_view.dart';
import '../features/accounting/account_models.dart';
import '../features/accounting/accounting_repository.dart';
import '../features/accounting/accounts_shell.dart';
import '../features/accounting/aging_view.dart';
import '../features/accounting/books_controller.dart';
import '../features/accounting/ledger_view.dart';
import '../features/accounting/overview_controller.dart';
import '../features/accounting/periods_view.dart';
import '../features/accounting/report_controllers.dart';
import '../features/accounting/report_view.dart';
import '../features/accounting/voucher_controllers.dart';
import '../features/accounting/voucher_form_view.dart';
import '../features/accounting/voucher_view.dart';
import '../features/fees/fee_controllers.dart';
import '../features/fees/fee_repository.dart';
import '../features/notifications/notifications.dart';
import '../features/notifications/notifications_view.dart';
import 'routes.dart';
import 'shared_pages.dart';

ApiClient get _api => SessionController.to.api;
FeeRepository get _fees => FeeRepository(_api);
BooksController get _books => BooksController.to;

/// Every screen of the accounts app with the controllers it owns.
final List<GetPage<dynamic>> accountsPages = [
  ...sharedPages,
  GetPage(
    name: Routes.shell,
    page: AccountsShellView.new,
    binding: BindingsBuilder<dynamic>(() {
      Get
        ..put(BooksController(AccountingRepository(_api)))
        ..put(AccountsShellController())
        ..put(NotificationsController(_api))
        ..lazyPut(() => OverviewController(_books, _fees))
        ..lazyPut(() => VouchersController(_books))
        ..lazyPut(() => AccountsController(_books))
        ..lazyPut(() => FeesController(_fees));
    }),
  ),
  GetPage(
    name: Routes.voucher,
    page: () {
      final id = Get.arguments as String;
      return VoucherView(id: id);
    },
    binding: BindingsBuilder<dynamic>(() {
      final id = Get.arguments as String;
      Get.put(VoucherController(_books, id), tag: id);
    }),
  ),
  GetPage(
    name: Routes.voucherForm,
    page: VoucherFormView.new,
    binding: BindingsBuilder.put(
      () => VoucherFormController(_books, Get.arguments as VoucherTarget),
    ),
  ),
  GetPage(
    name: Routes.ledger,
    page: LedgerView.new,
    binding: BindingsBuilder.put(() => LedgerController(_books, Get.arguments as Account)),
  ),
  GetPage(
    name: Routes.accountForm,
    page: AccountFormView.new,
    binding: BindingsBuilder.put(() => AccountFormController(_books, Get.arguments as Account?)),
  ),
  GetPage(
    name: Routes.report,
    page: () => Get.arguments == ReportKind.aging ? const AgingView() : const ReportView(),
    binding: BindingsBuilder<dynamic>(() {
      final kind = Get.arguments as ReportKind;
      if (kind == ReportKind.aging) {
        Get.put(AgingController(_books));
      } else {
        Get.put(ReportController(_books, kind));
      }
    }),
  ),
  GetPage(
    name: Routes.periods,
    page: PeriodsView.new,
    binding: BindingsBuilder.put(() => PeriodsController(_books)),
  ),
  GetPage(name: Routes.notifications, page: NotificationsView.new),
];
