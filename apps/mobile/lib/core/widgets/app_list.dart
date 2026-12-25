import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';

/// The one list row: leading mark, title, detail line, trailing slot.
class AppListRow extends StatelessWidget {
  const AppListRow({
    required this.title,
    this.detail,
    this.leading,
    this.trailing,
    this.below,
    this.onTap,
    this.strong = false,
    this.chevron = false,
    super.key,
  });

  final String title;
  final String? detail;
  final Widget? leading;
  final Widget? trailing;
  final Widget? below;
  final VoidCallback? onTap;
  final bool strong;
  final bool chevron;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 60),
          padding: const EdgeInsets.symmetric(horizontal: AppSpace.page, vertical: AppSpace.md),
          decoration: BoxDecoration(
            border: Border(bottom: BorderSide(color: colors.border)),
          ),
          child: Row(
            spacing: AppSpace.md,
            children: [
              ?leading,
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: context.textStyle(
                        AppText.row,
                        weight: strong ? FontWeight.w600 : FontWeight.w500,
                      ),
                    ),
                    if (detail != null && detail!.isNotEmpty)
                      Text(
                        detail!,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: context.detailStyle,
                      ),
                    if (below != null) ...[const SizedBox(height: 6), below!],
                  ],
                ),
              ),
              ?trailing,
              if (chevron)
                Icon(LucideIcons.chevronRightDir, size: 18, color: colors.mutedForeground),
            ],
          ),
        ),
      ),
    );
  }
}

/// A row that leads somewhere, on a menu screen.
class AppMenuRow extends StatelessWidget {
  const AppMenuRow(this.icon, this.title, this.onTap, {this.detail, super.key});

  final IconData icon;
  final String title;
  final VoidCallback onTap;
  final String? detail;

  @override
  Widget build(BuildContext context) => AppListRow(
    leading: Icon(icon, size: 22, color: context.colors.mutedForeground),
    title: title,
    detail: detail,
    chevron: true,
    onTap: onTap,
  );
}
