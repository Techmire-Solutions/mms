import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../attendance/class_list_view.dart';
import '../fees/fees_view.dart';
import '../home/home_view.dart';
import '../more/more_view.dart';
import '../people/people_controllers.dart';
import '../people/people_view.dart';

enum ShellTab {
  home(LucideIcons.house, 'home.title'),
  attendance(LucideIcons.calendarCheck, 'attendance.title'),
  people(LucideIcons.users, 'people.title'),
  fees(LucideIcons.wallet, 'fees.title'),
  more(LucideIcons.ellipsis, 'more.title');

  const ShellTab(this.icon, this.labelKey);

  final IconData icon;
  final String labelKey;

  bool allowedBy(AccessPolicy access) => switch (this) {
    ShellTab.home || ShellTab.more => true,
    // Classes come from the sessions module, so marking needs both.
    ShellTab.attendance =>
      access.canRead(AppModule.attendance) && access.canRead(AppModule.sessions),
    ShellTab.people => PeopleTab.values.any((t) => access.canRead(t.module)),
    ShellTab.fees => access.canRead(AppModule.finance),
  };
}

class ShellController extends GetxController {
  final Rx<ShellTab> _tab = Rx(ShellTab.home);

  /// Tabs opened so far. They stay alive so their lists keep their place.
  final Set<ShellTab> opened = {ShellTab.home};

  List<ShellTab> get tabs {
    final access = SessionController.to.access.value;
    return ShellTab.values.where((t) => t.allowedBy(access)).toList();
  }

  ShellTab get tab => tabs.contains(_tab.value) ? _tab.value : ShellTab.home;

  void open(ShellTab value) {
    opened.add(value);
    _tab.value = value;
  }
}

class ShellView extends GetView<ShellController> {
  const ShellView({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final tabs = controller.tabs;
    final current = controller.tab;
    return PopScope(
      canPop: current == ShellTab.home,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) controller.open(ShellTab.home);
      },
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: IndexedStack(
            index: tabs.indexOf(current),
            children: [
              for (final tab in tabs)
                controller.opened.contains(tab) ? _page(tab) : const SizedBox.shrink(),
            ],
          ),
        ),
        bottomNavigationBar: DecoratedBox(
          position: DecorationPosition.foreground,
          decoration: BoxDecoration(
            border: Border(top: BorderSide(color: context.colors.border)),
          ),
          // Five labels cannot grow without breaking mid-word on a small phone.
          child: MediaQuery.withClampedTextScaling(
            maxScaleFactor: 1,
            child: NavigationBar(
              selectedIndex: tabs.indexOf(current),
              onDestinationSelected: (index) => controller.open(tabs[index]),
              destinations: [
                for (final tab in tabs)
                  NavigationDestination(icon: Icon(tab.icon), label: tab.labelKey.tr),
              ],
            ),
          ),
        ),
      ),
    );
  });

  Widget _page(ShellTab tab) => switch (tab) {
    ShellTab.home => const HomeView(),
    ShellTab.attendance => const ClassListView(),
    ShellTab.people => const PeopleView(),
    ShellTab.fees => const FeesView(),
    ShellTab.more => const MoreView(),
  };
}
