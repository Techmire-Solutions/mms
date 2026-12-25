import 'package:get/get.dart';

import '../core/session/session_controller.dart';
import '../features/auth/auth_controller.dart';
import '../features/auth/connect_view.dart';
import '../features/auth/password_views.dart';
import '../features/auth/sign_in_view.dart';
import '../features/fees/fee_controllers.dart';
import '../features/fees/fee_models.dart';
import '../features/fees/fee_repository.dart';
import '../features/fees/invoice_view.dart';
import '../features/fees/payment_view.dart';
import '../features/more/settings_view.dart';
import 'routes.dart';

FeeRepository get _fees => FeeRepository(SessionController.to.api);

final _auth = BindingsBuilder<AuthController>.put(() => AuthController(SessionController.to));

/// Screens both apps open: signing in, collecting a fee and settings.
final List<GetPage<dynamic>> sharedPages = [
  GetPage(name: Routes.connect, page: ConnectView.new, binding: _auth),
  GetPage(name: Routes.signIn, page: SignInView.new, binding: _auth),
  GetPage(
    name: Routes.code,
    page: () => CodeView(request: Get.arguments as CodeRequest),
  ),
  GetPage(
    name: Routes.forgotPassword,
    page: () => ForgotPasswordView(email: Get.arguments as String? ?? ''),
  ),
  GetPage(
    name: Routes.changePassword,
    page: () => ChangePasswordView(required: Get.arguments == true),
    binding: _auth,
  ),
  GetPage(
    name: Routes.invoice,
    page: InvoiceView.new,
    binding: BindingsBuilder.put(() => InvoiceController(_fees, Get.arguments as Invoice)),
  ),
  GetPage(
    name: Routes.payment,
    page: PaymentView.new,
    binding: BindingsBuilder.put(() => PaymentController(_fees, Get.arguments as Invoice)),
  ),
  GetPage(name: Routes.settings, page: SettingsView.new),
];
