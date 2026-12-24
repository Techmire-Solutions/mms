import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import 'auth_controller.dart';

/// Shared layout for the screens before the app opens: heading, fields, one main button.
class AuthPage extends StatelessWidget {
  const AuthPage({
    required this.title,
    required this.text,
    required this.fields,
    required this.action,
    required this.onSubmit,
    this.below = const [],
    super.key,
  });

  final String title;
  final String text;
  final List<Widget> fields;
  final String action;
  final VoidCallback onSubmit;
  final List<Widget> below;

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<AuthController>();
    final canGoBack = Navigator.of(context).canPop();
    return Scaffold(
      body: SafeArea(
        child: AutofillGroup(
          child: ListView(
            padding: const EdgeInsets.symmetric(horizontal: AppSpace.xl),
            children: [
              SizedBox(
                height: 72,
                child: canGoBack
                    ? Align(
                        alignment: AlignmentDirectional.centerStart,
                        child: AppIconButton(
                          icon: LucideIcons.chevronLeftDir,
                          label: MaterialLocalizations.of(context).backButtonTooltip,
                          onPressed: () => Navigator.of(context).maybePop(),
                        ),
                      )
                    : null,
              ),
              Semantics(
                header: true,
                child: Text(title, style: context.textStyle(26, weight: FontWeight.w600)),
              ),
              const SizedBox(height: AppSpace.sm),
              Text(
                text,
                style: context.textStyle(AppText.row, color: context.colors.mutedForeground),
              ),
              const SizedBox(height: AppSpace.xl),
              Obx(() {
                final failure = controller.failure.value;
                if (failure == null) return const SizedBox.shrink();
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpace.lg),
                  child: AppNotice(
                    icon: LucideIcons.triangleAlert,
                    tone: AppTone.danger,
                    title: failure,
                  ),
                );
              }),
              for (final field in fields) ...[field, const SizedBox(height: AppSpace.lg)],
              Obx(() => AppButton(label: action, busy: controller.busy.value, onPressed: onSubmit)),
              const SizedBox(height: AppSpace.sm),
              ...below,
            ],
          ),
        ),
      ),
    );
  }
}
