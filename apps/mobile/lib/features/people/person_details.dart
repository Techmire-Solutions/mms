import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/contact_actions.dart';
import '../../core/utils/format.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/attendance_strip.dart';
import '../fees/fee_models.dart';
import 'people_controllers.dart';
import 'people_models.dart';
import 'person_page.dart';

class StudentDetailView extends GetView<StudentDetailController> {
  const StudentDetailView({super.key});

  @override
  Widget build(BuildContext context) {
    final student = controller.student;
    return Obx(() {
      final summary = controller.summary.value;
      return PersonPage(
        name: student.name,
        detail: [
          if (student.grNumber.isNotEmpty) ltr(student.grNumber),
          if (summary != null && summary.className.isNotEmpty) summary.className,
        ].join(' · '),
        phone: student.phone,
        email: student.email,
        badges: [
          if (student.status.isNotEmpty && student.status != 'active')
            AppBadge(statusLabel(student.status), tone: statusTone(student.status)),
        ],
        children: [
          if (summary != null && summary.total > 0) ...[
            _AttendanceCard(summary),
            const SizedBox(height: AppSpace.md),
          ],
          for (final invoice in controller.openInvoices) ...[
            _FeeCard(invoice, onReturn: controller.loadInvoices),
            const SizedBox(height: AppSpace.md),
          ],
          ...keyValueRows([
            ('field.father'.tr, student.fatherName),
            ('field.guardian'.tr, student.guardianName),
            ('field.phone'.tr, ltr(student.phone)),
            ('field.gender'.tr, student.gender.isEmpty ? '' : statusLabel(student.gender)),
            ('field.dob'.tr, formatDayText(student.dob)),
            ('field.joined'.tr, formatDayText(student.joined)),
            ('field.city'.tr, student.city),
          ]),
        ],
      );
    });
  }
}

class _AttendanceCard extends StatelessWidget {
  const _AttendanceCard(this.summary);

  final StudentSummary summary;

  @override
  Widget build(BuildContext context) {
    final percent = (summary.present * 100 / summary.total).round();
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'people.attendance30'.tr,
                  style: context.textStyle(AppText.body, weight: FontWeight.w600),
                ),
              ),
              Text(
                ltr('${formatCount(percent)}%'),
                style: context.textStyle(AppText.control, weight: FontWeight.w600),
              ),
            ],
          ),
          AttendanceStrip(
            parts: [
              (count: summary.present, label: 'attendance.present'.tr, tone: AppTone.success),
              (
                count: summary.total - summary.present,
                label: 'attendance.notPresent'.tr,
                tone: AppTone.danger,
              ),
            ],
          ),
          Text(
            'attendance.presentOf'.trParams({
              'present': formatCount(summary.present),
              'total': formatCount(summary.total),
            }),
            style: context.detailStyle,
          ),
        ],
      ),
    );
  }
}

class _FeeCard extends StatelessWidget {
  const _FeeCard(this.invoice, {required this.onReturn});

  final Invoice invoice;
  final Future<void> Function() onReturn;

  @override
  Widget build(BuildContext context) => AppCard(
    child: Row(
      spacing: AppSpace.md,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'fees.dueAmount'.trParams({'amount': invoice.balanceText}),
                style: context.textStyle(AppText.body, weight: FontWeight.w600),
              ),
              Text(
                'fees.dueOn'.trParams({'date': formatDayText(invoice.dueDate)}),
                style: context.detailStyle,
              ),
            ],
          ),
        ),
        ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 140),
          child: AppButton(
            label: SessionController.to.access.value.canWrite(AppModule.finance)
                ? 'fees.collectShort'.tr
                : 'action.open'.tr,
            compact: true,
            expand: false,
            onPressed: () async {
              await Get.toNamed<void>(Routes.invoice, arguments: invoice);
              await onReturn();
            },
          ),
        ),
      ],
    ),
  );
}

class ContactDetailView extends StatelessWidget {
  const ContactDetailView({required this.contact, super.key});

  final Contact contact;

  @override
  Widget build(BuildContext context) => PersonPage(
    name: contact.name,
    detail: '',
    phone: contact.phone,
    email: contact.emails.isEmpty ? '' : contact.emails.first.value,
    badges: [for (final tag in contact.tags) AppBadge(tag)],
    children: [
      if (contact.phones.isNotEmpty) ...[
        AppSectionTitle('field.phone'.tr, padded: false),
        ReachList(items: contact.phones, icon: LucideIcons.phone, onTap: ContactActions.call),
      ],
      if (contact.emails.isNotEmpty) ...[
        AppSectionTitle('field.email'.tr, padded: false),
        ReachList(items: contact.emails, icon: LucideIcons.mail, onTap: ContactActions.email),
      ],
      const SizedBox(height: AppSpace.lg),
      ...keyValueRows([
        ('field.gender'.tr, contact.gender.isEmpty ? '' : statusLabel(contact.gender)),
        ('field.address'.tr, contact.address),
      ]),
    ],
  );
}

class StaffDetailView extends StatelessWidget {
  const StaffDetailView({required this.member, super.key});

  final StaffMember member;

  @override
  Widget build(BuildContext context) => PersonPage(
    name: member.name,
    detail: member.designation,
    phone: member.phone,
    email: member.email,
    badges: [
      if (member.status.isNotEmpty && member.status != 'active')
        AppBadge(statusLabel(member.status), tone: statusTone(member.status)),
    ],
    children: keyValueRows([
      ('field.department'.tr, member.department),
      ('field.specialization'.tr, member.specialization),
      ('field.employeeId'.tr, ltr(member.employeeId)),
      ('field.phone'.tr, ltr(member.phone)),
      ('field.email'.tr, ltr(member.email)),
    ]),
  );
}
