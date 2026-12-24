import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';

enum AppButtonVariant { primary, outline, ghost, destructive }

/// The one button. Shows a spinner and stops taking taps while [busy].
class AppButton extends StatelessWidget {
  const AppButton({
    required this.label,
    required this.onPressed,
    this.variant = AppButtonVariant.primary,
    this.icon,
    this.busy = false,
    this.expand = true,
    this.compact = false,
    super.key,
  });

  final String label;
  final VoidCallback? onPressed;
  final AppButtonVariant variant;
  final IconData? icon;
  final bool busy;
  final bool expand;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final (background, foreground) = switch (variant) {
      AppButtonVariant.primary => (colors.primary, colors.primaryForeground),
      AppButtonVariant.outline => (colors.card, colors.foreground),
      AppButtonVariant.ghost => (Colors.transparent, colors.primary),
      AppButtonVariant.destructive => (colors.destructive, colors.destructiveForeground),
    };
    final height = compact ? AppSize.touch : AppSize.control;
    final style = TextButton.styleFrom(
      backgroundColor: background,
      foregroundColor: foreground,
      disabledBackgroundColor: background.withValues(alpha: background.a * 0.6),
      disabledForegroundColor: foreground.withValues(alpha: 0.8),
      minimumSize: Size(expand ? double.infinity : AppSize.touch, height),
      padding: EdgeInsets.symmetric(
        horizontal: expand || variant == AppButtonVariant.ghost ? AppSpace.sm : AppSpace.lg,
      ),
      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.md),
        side: variant == AppButtonVariant.outline
            ? BorderSide(color: colors.border)
            : BorderSide.none,
      ),
      textStyle: Theme.of(context).textTheme.bodyMedium
          ?.copyWith(fontSize: AppText.row, fontWeight: FontWeight.w600),
    );
    return TextButton(
      onPressed: busy ? null : onPressed,
      style: style,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: AppSpace.sm,
        children: [
          if (busy)
            SizedBox.square(
              dimension: 18,
              child: CircularProgressIndicator(strokeWidth: 2, color: foreground),
            )
          else if (icon != null)
            Icon(icon, size: 18),
          // Shrinks rather than cuts off, so large text settings keep the whole word.
          Flexible(
            child: FittedBox(fit: BoxFit.scaleDown, child: Text(label, maxLines: 1)),
          ),
        ],
      ),
    );
  }
}

/// Icon-only action with a spoken label and a full touch target.
class AppIconButton extends StatelessWidget {
  const AppIconButton({
    required this.icon,
    required this.label,
    required this.onPressed,
    this.outlined = false,
    this.badge = false,
    super.key,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onPressed;
  final bool outlined;
  final bool badge;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return IconButton(
      onPressed: onPressed,
      tooltip: label,
      icon: Badge(
        isLabelVisible: badge,
        backgroundColor: colors.destructive,
        smallSize: 8,
        child: Icon(icon, size: 22),
      ),
      color: colors.foreground,
      constraints: const BoxConstraints.tightFor(width: AppSize.touch, height: AppSize.touch),
      padding: EdgeInsets.zero,
      style: IconButton.styleFrom(
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
          side: outlined ? BorderSide(color: colors.border) : BorderSide.none,
        ),
      ),
    );
  }
}
