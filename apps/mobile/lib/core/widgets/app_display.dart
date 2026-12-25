import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';
import '../utils/format.dart';

enum AppTone { neutral, primary, success, warning, danger, info }

extension AppToneColor on AppTone {
  Color of(BuildContext context) {
    final colors = context.colors;
    return switch (this) {
      AppTone.neutral => colors.mutedForeground,
      AppTone.primary => colors.primary,
      AppTone.success => colors.success,
      AppTone.warning => colors.warning,
      AppTone.danger => colors.destructive,
      AppTone.info => colors.info,
    };
  }
}

class AppBadge extends StatelessWidget {
  const AppBadge(this.label, {this.tone = AppTone.neutral, super.key});

  final String label;
  final AppTone tone;

  @override
  Widget build(BuildContext context) {
    final color = tone.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: AppRadius.sm),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(AppRadius.full),
      ),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: context.textStyle(12, weight: FontWeight.w600, color: color),
      ),
    );
  }
}

class AppCard extends StatelessWidget {
  const AppCard({
    required this.child,
    this.padding = const EdgeInsets.all(AppSpace.lg),
    this.onTap,
    super.key,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final radius = BorderRadius.circular(AppRadius.lg);
    return Material(
      color: colors.card,
      shape: RoundedRectangleBorder(
        borderRadius: radius,
        side: BorderSide(color: colors.border),
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: radius,
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}

/// A named figure in a card, side by side with others.
class AppFigureTile extends StatelessWidget {
  const AppFigureTile(this.label, this.value, this.onTap, {this.tone, super.key});

  final String label;
  final String value;
  final VoidCallback? onTap;
  final AppTone? tone;

  @override
  Widget build(BuildContext context) => AppCard(
    onTap: onTap,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: AppSpace.xs,
      children: [
        Text(label, style: context.detailStyle),
        // Shrinks rather than wraps, so a long amount stays one number.
        FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(
            value,
            softWrap: false,
            style: context.textStyle(
              AppText.title,
              weight: FontWeight.w600,
              color: tone?.of(context),
            ),
          ),
        ),
      ],
    ),
  );
}

class AppAvatar extends StatelessWidget {
  const AppAvatar(this.name, {this.size = AppSize.touch, super.key});

  final String name;
  final double size;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: SizedBox.square(
      dimension: size,
      child: DecoratedBox(
        decoration: BoxDecoration(color: context.colors.muted, shape: BoxShape.circle),
        child: Center(
          child: MediaQuery.withNoTextScaling(
            child: Text(
              initials(name),
              style: context.textStyle(size * 0.32, weight: FontWeight.w600).copyWith(height: 1.2),
            ),
          ),
        ),
      ),
    ),
  );
}

/// One label and value line on a detail screen; blank values are skipped by the caller.
class AppKeyValue extends StatelessWidget {
  const AppKeyValue(this.label, this.value, {this.strong = false, this.last = false, super.key});

  final String label;
  final String value;
  final bool strong;
  final bool last;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 10),
    decoration: BoxDecoration(
      border: last ? null : Border(bottom: BorderSide(color: context.colors.border)),
    ),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: AppSpace.lg,
      children: [
        Text(
          label,
          style: context.textStyle(
            AppText.body,
            weight: strong ? FontWeight.w600 : FontWeight.w400,
            color: strong ? null : context.colors.mutedForeground,
          ),
        ),
        Expanded(
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: context.textStyle(
              AppText.body,
              weight: strong ? FontWeight.w600 : FontWeight.w500,
            ),
          ),
        ),
      ],
    ),
  );
}

/// Non-blank rows only, so an empty profile field never shows as a bare label.
List<Widget> keyValueRows(List<(String, String)> rows) {
  final shown = rows.where((r) => r.$2.isNotEmpty).toList();
  return [
    for (final (index, row) in shown.indexed)
      AppKeyValue(row.$1, row.$2, last: index == shown.length - 1),
  ];
}

class AppNotice extends StatelessWidget {
  const AppNotice({
    required this.icon,
    required this.title,
    this.text,
    this.tone = AppTone.warning,
    super.key,
  });

  final IconData icon;
  final String title;
  final String? text;
  final AppTone tone;

  @override
  Widget build(BuildContext context) {
    final color = tone.of(context);
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(AppSpace.lg),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: AppSpace.md,
          children: [
            Icon(icon, size: 22, color: color),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: context.textStyle(AppText.row, weight: FontWeight.w600, color: color),
                  ),
                  if (text != null) Text(text!, style: context.textStyle(AppText.body)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
