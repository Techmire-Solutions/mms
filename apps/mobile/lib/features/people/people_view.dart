import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/paging/paged_list.dart';
import '../../core/utils/contact_actions.dart';
import '../../core/utils/format.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_choices.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import 'people_controllers.dart';
import 'people_models.dart';

class PeopleView extends GetView<PeopleController> {
  const PeopleView({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final tabs = controller.tabs;
    final tab = controller.tab;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppHeader(root: true, title: 'people.title'.tr),
        if (tabs.length > 1)
          AppSegments<PeopleTab>(
            choices: [for (final t in tabs) (value: t, label: 'people.${t.name}'.tr)],
            selected: tab,
            onSelected: controller.select,
          ),
        Expanded(
          child: switch (tab) {
            PeopleTab.students => const _StudentList(),
            PeopleTab.contacts => const _ContactList(),
            PeopleTab.staff => const _StaffList(),
          },
        ),
      ],
    );
  });
}

class _StudentList extends GetView<StudentsController> {
  const _StudentList();

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      AppSearchField(hint: 'people.searchStudents'.tr, onChanged: controller.searchFor),
      _Filters(controller, const ['all', 'active', 'new', 'graduated']),
      Expanded(
        child: PagedList<Student>(
          controller: controller,
          emptyTitle: 'people.noStudents'.tr,
          itemBuilder: (context, student) => AppListRow(
            leading: AppAvatar(student.name),
            title: student.name,
            detail: ltr(student.grNumber),
            trailing: student.status == 'active' || student.status.isEmpty
                ? null
                : AppBadge(statusLabel(student.status), tone: statusTone(student.status)),
            chevron: true,
            onTap: () => Get.toNamed<void>(Routes.student, arguments: student),
          ),
        ),
      ),
    ],
  );
}

class _ContactList extends GetView<ContactsController> {
  const _ContactList();

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      AppSearchField(hint: 'people.searchContacts'.tr, onChanged: controller.searchFor),
      _Filters(controller, const ['all', 'whatsapp', 'recent', 'missingInfo']),
      Expanded(
        child: PagedList<Contact>(
          controller: controller,
          emptyTitle: 'people.noContacts'.tr,
          itemBuilder: (context, contact) => AppListRow(
            leading: AppAvatar(contact.name),
            title: contact.name,
            detail: [
              if (contact.tags.isNotEmpty) contact.tags.take(2).join(', '),
              if (contact.phone.isNotEmpty) ltr(contact.phone),
            ].join(' · '),
            trailing: contact.phone.isEmpty ? null : _CallButton(contact.name, contact.phone),
            onTap: () => Get.toNamed<void>(Routes.contact, arguments: contact),
          ),
        ),
      ),
    ],
  );
}

class _StaffList extends GetView<StaffController> {
  const _StaffList();

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      AppSearchField(hint: 'people.searchStaff'.tr, onChanged: controller.searchFor),
      Expanded(
        child: PagedList<StaffMember>(
          controller: controller,
          emptyTitle: 'people.noStaff'.tr,
          itemBuilder: (context, member) => AppListRow(
            leading: AppAvatar(member.name),
            title: member.name,
            detail: [
              member.designation,
              member.department,
            ].where((part) => part.isNotEmpty).join(' · '),
            trailing: member.phone.isEmpty ? null : _CallButton(member.name, member.phone),
            onTap: () => Get.toNamed<void>(Routes.staff, arguments: member),
          ),
        ),
      ),
    ],
  );
}

class _CallButton extends StatelessWidget {
  const _CallButton(this.name, this.phone);

  final String name;
  final String phone;

  @override
  Widget build(BuildContext context) => AppIconButton(
    icon: LucideIcons.phone,
    label: 'action.callPerson'.trParams({'name': name}),
    onPressed: () => ContactActions.call(phone),
  );
}

class _Filters extends StatelessWidget {
  const _Filters(this.controller, this.filters);

  final FilteredController<Object> controller;
  final List<String> filters;

  @override
  Widget build(BuildContext context) => Obx(
    () => AppFilterChips<String>(
      choices: [for (final f in filters) (value: f, label: 'filter.$f'.tr)],
      selected: controller.filter.value,
      onSelected: controller.applyFilter,
    ),
  );
}
