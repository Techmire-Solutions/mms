import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import 'app_overlays.dart';

/// Asks before the back button, gesture or arrow throws away what was typed.
class AppLeaveGuard extends StatelessWidget {
  const AppLeaveGuard({required this.edited, required this.child, this.changes, super.key});

  final bool Function() edited;

  /// Text controllers and the like, for edits that do not rebuild this widget by themselves.
  final Listenable? changes;
  final Widget child;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: changes ?? const AlwaysStoppedAnimation(0),
    builder: (context, child) => PopScope(
      canPop: !edited(),
      onPopInvokedWithResult: (popped, _) async {
        if (popped) return;
        final navigator = Navigator.of(context);
        final leave = await confirmAction(
          title: 'form.discardTitle'.tr,
          text: 'form.discardText'.tr,
          action: 'form.discard'.tr,
          destructive: true,
        );
        if (leave) navigator.pop();
      },
      child: child!,
    ),
    child: child,
  );
}
