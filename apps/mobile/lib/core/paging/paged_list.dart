import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';
import '../widgets/app_button.dart';
import '../widgets/app_field.dart';
import '../widgets/app_states.dart';
import 'paged_controller.dart';

/// Loading, empty, error and endless-scroll states for a [PagedController].
class PagedList<T> extends StatelessWidget {
  const PagedList({
    required this.controller,
    required this.itemBuilder,
    required this.emptyTitle,
    this.emptyText,
    super.key,
  });

  final PagedController<T> controller;
  final Widget Function(BuildContext context, T item) itemBuilder;
  final String emptyTitle;
  final String? emptyText;

  @override
  Widget build(BuildContext context) => Obx(() {
    final items = controller.items;
    final error = controller.error.value;
    if (items.isEmpty) {
      if (controller.loading.value) return const AppLoadingRows();
      if (error != null) {
        return AppErrorState(error, onRetry: controller.reload);
      }
      final searching = controller.search.value.isNotEmpty;
      return RefreshIndicator(
        onRefresh: controller.refreshList,
        child: AppMessage(
          icon: searching ? LucideIcons.searchX : LucideIcons.inbox,
          title: searching ? 'state.noMatches'.tr : emptyTitle,
          text: searching ? 'state.noMatchesHint'.tr : emptyText,
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: controller.refreshList,
      child: NotificationListener<ScrollNotification>(
        onNotification: (notification) {
          if (notification.metrics.extentAfter < 400) controller.loadMore();
          return false;
        },
        child: ListView.builder(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.only(bottom: AppSpace.xl),
          itemCount: items.length + 1,
          itemBuilder: (context, index) => index < items.length
              ? itemBuilder(context, items[index])
              : _ListEnd(
                  busy: controller.loadingMore.value,
                  error: error,
                  onRetry: controller.refreshList,
                ),
        ),
      ),
    );
  });
}

class _ListEnd extends StatelessWidget {
  const _ListEnd({required this.busy, required this.error, required this.onRetry});

  final bool busy;
  final Object? error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    if (busy) {
      return const Padding(
        padding: EdgeInsets.all(AppSpace.xl),
        child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
      );
    }
    if (error == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.all(AppSpace.lg),
      child: Column(
        spacing: AppSpace.sm,
        children: [
          Text(errorText(error!), textAlign: TextAlign.center, style: context.detailStyle),
          AppButton(
            label: 'action.retry'.tr,
            variant: AppButtonVariant.outline,
            expand: false,
            onPressed: onRetry,
          ),
        ],
      ),
    );
  }
}

class AppSearchField extends StatelessWidget {
  const AppSearchField({required this.hint, required this.onChanged, super.key});

  final String hint;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.xs, AppSpace.page, AppSpace.md),
    child: TextField(
      onChanged: onChanged,
      textInputAction: TextInputAction.search,
      autocorrect: false,
      style: context.textStyle(AppText.control),
      decoration: appInputDecoration(
        context,
        hint: hint,
        prefix: Icon(LucideIcons.search, size: 20, color: context.colors.mutedForeground),
      ),
    ),
  );
}
