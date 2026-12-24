import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';
import 'app_button.dart';

/// Screen frame: header, body, and an optional pinned action bar.
class AppPage extends StatelessWidget {
  const AppPage({
    required this.child,
    this.title = '',
    this.subtitle,
    this.actions = const [],
    this.footer,
    super.key,
  });

  final String title;
  final String? subtitle;
  final List<Widget> actions;
  final Widget child;
  final Widget? footer;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      bottom: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AppHeader(title: title, subtitle: subtitle, actions: actions),
          Expanded(child: child),
          if (footer != null) AppFooter(child: footer!),
        ],
      ),
    ),
  );
}

class AppHeader extends StatelessWidget {
  const AppHeader({
    required this.title,
    this.subtitle,
    this.actions = const [],
    this.root = false,
    super.key,
  });

  final String title;
  final String? subtitle;
  final List<Widget> actions;

  /// Tab screens carry a large title and no back button.
  final bool root;

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: const BoxConstraints(minHeight: 56),
    child: Padding(
      padding: EdgeInsetsDirectional.fromSTEB(
        root ? AppSpace.page : AppSpace.sm,
        6,
        AppSpace.sm,
        6,
      ),
      child: Row(
        children: [
          if (!root)
            AppIconButton(
              icon: LucideIcons.chevronLeftDir,
              label: MaterialLocalizations.of(context).backButtonTooltip,
              // Not Get.back: that would skip a screen's leave guard.
              onPressed: () => Navigator.of(context).maybePop(),
            ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Semantics(
                  header: true,
                  child: Text(
                    title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: context.textStyle(
                      root ? AppText.page : AppText.title,
                      weight: FontWeight.w600,
                    ),
                  ),
                ),
                if (subtitle != null) Text(subtitle!, style: context.detailStyle),
              ],
            ),
          ),
          ...actions,
        ],
      ),
    ),
  );
}

class AppFooter extends StatelessWidget {
  const AppFooter({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      border: Border(top: BorderSide(color: context.colors.border)),
    ),
    child: SafeArea(
      top: false,
      minimum: const EdgeInsets.only(bottom: AppSpace.md),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.md, AppSpace.page, 0),
        child: child,
      ),
    ),
  );
}

class AppSectionTitle extends StatelessWidget {
  const AppSectionTitle(this.title, {this.padded = true, super.key});

  final String title;
  final bool padded;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(
      padded ? AppSpace.page : 0,
      AppSpace.lg,
      padded ? AppSpace.page : 0,
      AppSpace.xs,
    ),
    child: Semantics(
      header: true,
      child: Text(title, style: context.textStyle(AppText.row, weight: FontWeight.w600)),
    ),
  );
}
