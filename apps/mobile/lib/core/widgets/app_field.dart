import 'package:flutter/services.dart';
import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';

/// Label above, help or error below. Every form control sits in one of these.
class AppFieldFrame extends StatelessWidget {
  const AppFieldFrame({required this.label, required this.child, this.help, this.error, super.key});

  final String label;
  final Widget child;
  final String? help;
  final String? error;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final note = error ?? help;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ExcludeSemantics(
          child: Text(label, style: context.textStyle(AppText.body, weight: FontWeight.w500)),
        ),
        const SizedBox(height: AppSpace.sm - 2),
        child,
        if (note != null) ...[
          const SizedBox(height: AppSpace.sm - 2),
          Semantics(
            liveRegion: error != null,
            child: Text(
              note,
              style: context.textStyle(
                AppText.detail,
                color: error == null ? colors.mutedForeground : colors.destructive,
              ),
            ),
          ),
        ],
      ],
    );
  }
}

InputDecoration appInputDecoration(
  BuildContext context, {
  String? hint,
  bool invalid = false,
  Widget? prefix,
  Widget? suffix,
}) {
  final colors = context.colors;
  OutlineInputBorder border(Color color, [double width = 1]) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(AppRadius.md),
    borderSide: BorderSide(color: color, width: width),
  );
  return InputDecoration(
    hintText: hint,
    hintStyle: context.textStyle(AppText.control, color: colors.mutedForeground),
    prefixIcon: prefix,
    suffixIcon: suffix,
    isDense: true,
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
    constraints: const BoxConstraints(minHeight: AppSize.control),
    enabledBorder: border(invalid ? colors.destructive : colors.border),
    disabledBorder: border(colors.border),
    focusedBorder: border(invalid ? colors.destructive : colors.primary, 2),
  );
}

class AppTextField extends StatefulWidget {
  const AppTextField({
    required this.label,
    required this.controller,
    this.help,
    this.error,
    this.hint,
    this.obscure = false,
    this.enabled = true,
    this.autofocus = false,
    this.maxLines = 1,
    this.maxLength,
    this.keyboardType,
    this.textInputAction,
    this.autofillHints,
    this.forceLtr = false,
    this.onSubmitted,
    super.key,
  });

  final String label;
  final TextEditingController controller;
  final String? help;
  final String? error;
  final String? hint;
  final bool obscure;
  final bool enabled;
  final bool autofocus;
  final int maxLines;
  final int? maxLength;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final Iterable<String>? autofillHints;

  /// Emails, addresses and codes read left to right in every language.
  final bool forceLtr;
  final VoidCallback? onSubmitted;

  @override
  State<AppTextField> createState() => _AppTextFieldState();
}

class _AppTextFieldState extends State<AppTextField> {
  late bool _hidden = widget.obscure;

  @override
  Widget build(BuildContext context) {
    return AppFieldFrame(
      label: widget.label,
      help: widget.help,
      error: widget.error,
      child: Semantics(
        label: widget.label,
        child: TextField(
          controller: widget.controller,
          obscureText: _hidden,
          enabled: widget.enabled,
          autofocus: widget.autofocus,
          maxLines: widget.obscure ? 1 : widget.maxLines,
          keyboardType: widget.keyboardType,
          textInputAction: widget.textInputAction,
          autofillHints: widget.autofillHints,
          autocorrect: !widget.forceLtr && !widget.obscure,
          enableSuggestions: !widget.forceLtr && !widget.obscure,
          textDirection: widget.forceLtr ? TextDirection.ltr : null,
          inputFormatters: [
            if (widget.maxLength != null) LengthLimitingTextInputFormatter(widget.maxLength),
          ],
          onSubmitted: (_) => widget.onSubmitted?.call(),
          style: context.textStyle(AppText.control),
          decoration: appInputDecoration(
            context,
            hint: widget.hint,
            invalid: widget.error != null,
            suffix: widget.obscure
                ? IconButton(
                    tooltip: _hidden ? 'auth.showPassword'.tr : 'auth.hidePassword'.tr,
                    icon: Icon(_hidden ? LucideIcons.eye : LucideIcons.eyeOff, size: 20),
                    onPressed: () => setState(() => _hidden = !_hidden),
                  )
                : null,
          ),
        ),
      ),
    );
  }
}

/// A field that opens something (date picker, list) instead of a keyboard.
class AppPickerField extends StatelessWidget {
  const AppPickerField({
    required this.label,
    required this.value,
    required this.onTap,
    this.icon = LucideIcons.chevronDown,
    this.placeholder = '',
    this.error,
    super.key,
  });

  final String label;
  final String value;
  final String placeholder;
  final VoidCallback onTap;
  final IconData icon;
  final String? error;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return AppFieldFrame(
      label: label,
      error: error,
      child: Semantics(
        button: true,
        label: '$label, $value',
        excludeSemantics: true,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(AppRadius.md),
          child: InputDecorator(
            decoration: appInputDecoration(
              context,
              invalid: error != null,
              suffix: Icon(icon, size: 20, color: colors.mutedForeground),
            ),
            child: FittedBox(
              fit: BoxFit.scaleDown,
              alignment: AlignmentDirectional.centerStart,
              child: Text(
                value.isEmpty ? placeholder : value,
                maxLines: 1,
                style: context.textStyle(
                  AppText.control,
                  color: value.isEmpty ? colors.mutedForeground : colors.foreground,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The search box above a list.
class AppSearchField extends StatelessWidget {
  const AppSearchField({required this.hint, required this.onChanged, super.key});

  final String hint;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.xs, AppSpace.page, AppSpace.md),
    child: TextField(
      onChanged: onChanged,
      textInputAction: TextInputAction.search,
      autocorrect: false,
      style: context.textStyle(AppText.control),
      decoration: appInputDecoration(
        context,
        hint: hint,
        prefix: Icon(LucideIcons.search, size: 20, color: context.colors.mutedForeground),
      ),
    ),
  );
}
