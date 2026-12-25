import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/session/access_policy.dart';
import '../../core/widgets/app_tab_shell.dart';
import '../attendance/class_list_view.dart';
import '../fees/fees_view.dart';
import '../home/home_view.dart';
import '../more/more_view.dart';
import '../people/people_controllers.dart';
import '../people/people_view.dart';

enum ShellTab implements AppTab {
  home(LucideIcons.house, 'home.title', HomeView()),
  attendance(LucideIcons.calendarCheck, 'attendance.title', ClassListView()),
  people(LucideIcons.users, 'people.title', PeopleView()),
  fees(LucideIcons.wallet, 'fees.title', FeesView()),
  more(LucideIcons.ellipsis, 'more.title', MoreView());

  const ShellTab(this.icon, this.labelKey, this.page);

  @override
  final IconData icon;
  @override
  final String labelKey;
  @override
  final Widget page;

  @override
  bool allowedBy(AccessPolicy access) => switch (this) {
    ShellTab.home || ShellTab.more => true,
    // Classes come from the sessions module, so marking needs both.
    ShellTab.attendance =>
      access.canRead(AppModule.attendance) && access.canRead(AppModule.sessions),
    ShellTab.people => PeopleTab.values.any((t) => access.canRead(t.module)),
    ShellTab.fees => access.canRead(AppModule.finance),
  };
}

class ShellController extends AppTabController<ShellTab> {
  ShellController() : super(ShellTab.values);
}

class ShellView extends GetView<ShellController> {
  const ShellView({super.key});

  @override
  Widget build(BuildContext context) => AppTabShell(controller: controller);
}
