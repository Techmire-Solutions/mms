import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../network/api_exception.dart';
import '../theme/app_tokens.dart';
import '../utils/json.dart';
import 'app_button.dart';

/// The sentence shown for a failure. The server's own text is English only, so it is used
/// just where the app has no translation for the problem.
String errorText(Object error) => switch (error) {
  NetworkException() => 'error.offline'.tr,
  SessionEndedException() => 'error.sessionEnded'.tr,
  ApiException(:final body, :final type) when _known(body, type) != null => _known(body, type)!,
  ApiException(isForbidden: true) => 'error.forbidden'.tr,
  ApiException(isRateLimited: true) => 'error.rateLimited'.tr,
  ApiException(:final status, :final message) when status < 500 && message.isNotEmpty => message,
  _ => 'error.unexpected'.tr,
};

/// The translation for the problem's own code, when there is one.
String? _known(Json body, String type) {
  for (final name in [body.str('code'), type]) {
    final key = 'error.$name';
    if (name.isNotEmpty && key.tr != key) return key.tr;
  }
  return null;
}

class AppMessage extends StatelessWidget {
  const AppMessage({required this.icon, required this.title, this.text, this.action, super.key});

  final IconData icon;
  final String title;
  final String? text;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Center(
    child: SingleChildScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(AppSpace.xl),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        spacing: AppSpace.sm,
        children: [
          Icon(icon, size: 32, color: context.colors.mutedForeground),
          Text(
            title,
            textAlign: TextAlign.center,
            style: context.textStyle(AppText.control, weight: FontWeight.w600),
          ),
          if (text != null)
            Text(
              text!,
              textAlign: TextAlign.center,
              style: context.textStyle(AppText.body, color: context.colors.mutedForeground),
            ),
          if (action != null) ...[const SizedBox(height: AppSpace.sm), action!],
        ],
      ),
    ),
  );
}

class AppErrorState extends StatelessWidget {
  const AppErrorState(this.error, {required this.onRetry, super.key});

  final Object error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => AppMessage(
    icon: error is NetworkException ? LucideIcons.cloudOff : LucideIcons.triangleAlert,
    title: 'error.title'.tr,
    text: errorText(error),
    action: AppButton(
      label: 'action.retry'.tr,
      variant: AppButtonVariant.outline,
      expand: false,
      onPressed: onRetry,
    ),
  );
}

/// Grey rows in the shape of the list that is loading.
class AppLoadingRows extends StatelessWidget {
  const AppLoadingRows({this.rows = 8, super.key});

  final int rows;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'state.loading'.tr,
    child: ListView.builder(
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
      itemCount: rows,
      itemBuilder: (context, index) => Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpace.md),
        child: Row(
          spacing: AppSpace.md,
          children: [
            const AppSkeleton(width: AppSize.touch, height: AppSize.touch, radius: AppRadius.full),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: AppSpace.sm,
                children: [
                  AppSkeleton(width: index.isEven ? 180 : 140, height: 14),
                  AppSkeleton(width: index.isEven ? 110 : 150, height: 11),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class AppSkeleton extends StatelessWidget {
  const AppSkeleton({required this.height, this.width, this.radius = AppRadius.sm, super.key});

  final double height;
  final double? width;
  final double radius;

  @override
  Widget build(BuildContext context) => Container(
    width: width,
    height: height,
    decoration: BoxDecoration(
      color: context.colors.muted,
      borderRadius: BorderRadius.circular(radius),
    ),
  );
}
