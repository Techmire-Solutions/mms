import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';
import 'app_button.dart';
import 'app_choices.dart';
import 'app_field.dart';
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

/// Like [showAppPicker] for a list too long to scan, with a search box on top.
Future<T?> showAppSearchPicker<T>({
  required String title,
  required String hint,
  required List<T> items,
  required bool Function(T item, String search) matches,
  required Choice<T> Function(T item) choice,
  String Function(T item)? detail,
}) => showAppSheet<T>(
  title: title,
  builder: (context) =>
      _SearchPicker(hint: hint, items: items, matches: matches, choice: choice, detail: detail),
);

class _SearchPicker<T> extends StatefulWidget {
  const _SearchPicker({
    required this.hint,
    required this.items,
    required this.matches,
    required this.choice,
    required this.detail,
  });

  final String hint;
  final List<T> items;
  final bool Function(T item, String search) matches;
  final Choice<T> Function(T item) choice;
  final String Function(T item)? detail;

  @override
  State<_SearchPicker<T>> createState() => _SearchPickerState<T>();
}

class _SearchPickerState<T> extends State<_SearchPicker<T>> {
  /// A sheet draws every row at once, so a very long list is cut and says so.
  static const _most = 100;

  String _search = '';

  @override
  Widget build(BuildContext context) {
    final found = widget.items.where((item) => widget.matches(item, _search)).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSearchField(hint: widget.hint, onChanged: (value) => setState(() => _search = value)),
        for (final item in found.take(_most))
          AppListRow(
            title: widget.choice(item).label,
            detail: widget.detail?.call(item),
            onTap: () => Navigator.of(context).pop(widget.choice(item).value),
          ),
        if (found.isEmpty || found.length > _most)
          Padding(
            padding: const EdgeInsets.all(AppSpace.page),
            child: Text(
              found.isEmpty ? 'state.noMatches'.tr : 'state.moreMatches'.tr,
              textAlign: TextAlign.center,
              style: context.detailStyle,
            ),
          ),
      ],
    );
  }
}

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

Future<DateTimeRange?> pickDays({DateTimeRange? initial}) async {
  final context = Get.key.currentContext;
  if (context == null) return null;
  return showDateRangePicker(
    context: context,
    initialDateRange: initial,
    firstDate: DateTime(2000),
    lastDate: DateTime(DateTime.now().year + 5),
  );
}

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
