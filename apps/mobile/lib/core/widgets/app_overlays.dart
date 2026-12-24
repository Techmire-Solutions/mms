import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';
import 'app_button.dart';
import 'app_choices.dart';
import 'app_list.dart';

final GlobalKey<ScaffoldMessengerState> appMessengerKey = GlobalKey<ScaffoldMessengerState>();

/// Short confirmation at the bottom of whatever screen is showing.
void showToast(String message) => appMessengerKey.currentState
  ?..hideCurrentSnackBar()
  ..showSnackBar(SnackBar(content: Text(message)));

Future<T?> showAppSheet<T>({required String title, required WidgetBuilder builder}) {
  final context = Get.key.currentContext;
  if (context == null) return Future.value();
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (context) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
        top: false,
        minimum: const EdgeInsets.only(bottom: AppSpace.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpace.page, 0, AppSpace.page, AppSpace.md),
              child: Semantics(
                header: true,
                child: Text(
                  title,
                  style: context.textStyle(AppText.title, weight: FontWeight.w600),
                ),
              ),
            ),
            Flexible(
              child: SingleChildScrollView(child: Builder(builder: builder)),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Pick one from a list; returns null when dismissed.
Future<T?> showAppPicker<T>({
  required String title,
  required List<Choice<T>> choices,
  T? selected,
}) => showAppSheet<T>(
  title: title,
  builder: (context) => Column(
    children: [
      for (final choice in choices)
        AppListRow(
          title: choice.label,
          strong: choice.value == selected,
          trailing: choice.value == selected
              ? Icon(LucideIcons.check, size: 20, color: context.colors.primary)
              : null,
          onTap: () => Navigator.of(context).pop(choice.value),
        ),
    ],
  ),
);

Future<bool> confirmAction({
  required String title,
  required String text,
  required String action,
  bool destructive = false,
}) async =>
    await showAppSheet<bool>(
      title: title,
      builder: (context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: AppSpace.md,
          children: [
            Text(text, style: context.textStyle(AppText.row)),
            const SizedBox(height: AppSpace.xs),
            AppButton(
              label: action,
              variant: destructive ? AppButtonVariant.destructive : AppButtonVariant.primary,
              onPressed: () => Navigator.of(context).pop(true),
            ),
            AppButton(
              label: 'action.cancel'.tr,
              variant: AppButtonVariant.outline,
              onPressed: () => Navigator.of(context).pop(false),
            ),
          ],
        ),
      ),
    ) ??
    false;

Future<DateTime?> pickDay({required DateTime initial, DateTime? first, DateTime? last}) async {
  final context = Get.key.currentContext;
  if (context == null) return null;
  return showDatePicker(
    context: context,
    initialDate: initial,
    firstDate: first ?? DateTime(2000),
    lastDate: last ?? DateTime(DateTime.now().year + 5),
  );
}
