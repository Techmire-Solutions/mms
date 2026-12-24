import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/contact_actions.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_page.dart';

/// Shared layout for students, contacts and staff: who it is, how to reach them, then
/// their details.
class PersonPage extends StatelessWidget {
  const PersonPage({
    required this.name,
    required this.detail,
    required this.phone,
    required this.children,
    this.email = '',
    this.badges = const [],
    super.key,
  });

  final String name;
  final String detail;
  final String phone;
  final String email;
  final List<Widget> badges;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => AppPage(
    child: ListView(
      padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.xs, AppSpace.page, AppSpace.xl),
      children: [
        Row(
          spacing: AppSpace.lg,
          children: [
            AppAvatar(name, size: 64),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: AppSpace.xs,
                children: [
                  Semantics(
                    header: true,
                    child: Text(name, style: context.textStyle(22, weight: FontWeight.w600)),
                  ),
                  if (detail.isNotEmpty)
                    Text(
                      detail,
                      style: context.textStyle(AppText.body, color: context.colors.mutedForeground),
                    ),
                  if (badges.isNotEmpty)
                    Wrap(spacing: AppSpace.sm, runSpacing: AppSpace.xs, children: badges),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpace.lg),
        _ReachRow(phone: phone, email: email),
        ...children,
      ],
    ),
  );
}

class _ReachRow extends StatelessWidget {
  const _ReachRow({required this.phone, required this.email});

  final String phone;
  final String email;

  @override
  Widget build(BuildContext context) {
    final actions = [
      if (phone.isNotEmpty) (LucideIcons.phone, 'action.call'.tr, () => ContactActions.call(phone)),
      if (ContactActions.canWhatsApp(phone))
        (LucideIcons.messageCircle, 'action.whatsApp'.tr, () => ContactActions.whatsApp(phone))
      else if (phone.isNotEmpty)
        (LucideIcons.messageSquare, 'action.sms'.tr, () => ContactActions.sms(phone)),
      if (email.isNotEmpty)
        (LucideIcons.mail, 'action.email'.tr, () => ContactActions.email(email)),
    ];
    if (actions.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpace.lg),
      child: Row(
        spacing: AppSpace.sm,
        children: [
          for (final (icon, label, onPressed) in actions)
            Expanded(
              child: AppButton(
                icon: icon,
                label: label,
                variant: AppButtonVariant.outline,
                onPressed: onPressed,
              ),
            ),
        ],
      ),
    );
  }
}

/// Every number and address, each with its own action.
class ReachList extends StatelessWidget {
  const ReachList({required this.items, required this.icon, required this.onTap, super.key});

  final List<({String label, String value})> items;
  final IconData icon;
  final ValueChanged<String> onTap;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (final item in items)
        Container(
          padding: const EdgeInsets.symmetric(vertical: AppSpace.xs),
          decoration: BoxDecoration(
            border: Border(bottom: BorderSide(color: context.colors.border)),
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      ltr(item.value),
                      style: context.textStyle(AppText.row, weight: FontWeight.w500),
                    ),
                    if (item.label.isNotEmpty) Text(item.label, style: context.detailStyle),
                  ],
                ),
              ),
              AppIconButton(
                icon: icon,
                label:
                    '${icon == LucideIcons.phone ? 'action.call'.tr : 'action.email'.tr}: '
                    '${item.value}',
                onPressed: () => onTap(item.value),
              ),
            ],
          ),
        ),
    ],
  );
}
