import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../session/access_policy.dart';
import '../session/session_controller.dart';
import '../theme/app_tokens.dart';

/// One tab of the bottom bar. Implemented by each app's own enum.
abstract interface class AppTab {
  IconData get icon;
  String get labelKey;
  Widget get page;
  bool allowedBy(AccessPolicy access);
}

/// Which tabs this person may open and which one is showing.
abstract class AppTabController<T extends AppTab> extends GetxController {
  AppTabController(this.all) : _tab = Rx(all.first), opened = {all.first};

  /// Every tab in bar order. The first is always allowed and is where back leads.
  final List<T> all;
  final Rx<T> _tab;

  /// Tabs opened so far. They stay alive so their lists keep their place.
  final Set<T> opened;

  T get first => all.first;

  List<T> get tabs {
    final access = SessionController.to.access.value;
    return all.where((t) => t.allowedBy(access)).toList();
  }

  T get tab => tabs.contains(_tab.value) ? _tab.value : first;

  void open(T value) {
    opened.add(value);
    _tab.value = value;
  }
}

class AppTabShell<T extends AppTab> extends StatelessWidget {
  const AppTabShell({required this.controller, super.key});

  final AppTabController<T> controller;

  @override
  Widget build(BuildContext context) => Obx(() {
    final tabs = controller.tabs;
    final current = controller.tab;
    return PopScope(
      canPop: current == controller.first,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) controller.open(controller.first);
      },
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: IndexedStack(
            index: tabs.indexOf(current),
            children: [
              for (final tab in tabs)
                controller.opened.contains(tab) ? tab.page : const SizedBox.shrink(),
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
}
