import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_field.dart';
import '../more/language_picker.dart';
import 'auth_controller.dart';
import 'auth_page.dart';

class ConnectView extends StatefulWidget {
  const ConnectView({super.key});

  @override
  State<ConnectView> createState() => _ConnectViewState();
}

class _ConnectViewState extends State<ConnectView> {
  final TextEditingController _address = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  void _submit() {
    final origin = parseWorkspaceAddress(_address.text);
    setState(() => _error = origin == null ? 'auth.addressInvalid'.tr : null);
    if (origin != null) Get.find<AuthController>().connect(origin);
  }

  @override
  Widget build(BuildContext context) => AuthPage(
    title: 'auth.connectTitle'.tr,
    text: 'auth.connectText'.tr,
    fields: [
      AppTextField(
        label: 'auth.address'.tr,
        controller: _address,
        forceLtr: true,
        hint: 'noor-ul-huda',
        help: 'auth.addressHelp'.trParams({'example': ltr('noor-ul-huda.${AppConfig.appDomain}')}),
        error: _error,
        keyboardType: TextInputType.url,
        textInputAction: TextInputAction.go,
        onSubmitted: _submit,
      ),
    ],
    action: 'action.continue'.tr,
    onSubmit: _submit,
    below: [
      AppButton(
        label: 'settings.language'.tr,
        variant: AppButtonVariant.ghost,
        onPressed: pickLanguage,
      ),
    ],
  );
}
