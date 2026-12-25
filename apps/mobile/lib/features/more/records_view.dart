import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/paging/paged_list.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import 'records.dart';

class RecordsView extends GetView<RecordsController> {
  const RecordsView({super.key});

  @override
  Widget build(BuildContext context) => AppPage(
    title: controller.kind.titleKey.tr,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSearchField(hint: 'action.search'.tr, onChanged: controller.searchFor),
        Expanded(
          child: PagedList<RecordRow>(
            controller: controller,
            emptyTitle: 'records.none'.tr,
            itemBuilder: (context, row) => AppListRow(
              title: row.title,
              detail: row.detail,
              trailing: row.status.isNotEmpty
                  ? AppBadge(statusLabel(row.status), tone: statusTone(row.status))
                  : row.value.isNotEmpty
                  ? Text(row.value, style: context.detailStyle)
                  : null,
              onTap: () => showAppSheet<void>(title: row.title, builder: (_) => _RecordSheet(row)),
            ),
          ),
        ),
      ],
    ),
  );
}

class _RecordSheet extends StatelessWidget {
  const _RecordSheet(this.row);

  final RecordRow row;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (row.text.isNotEmpty) ...[
          Text(row.text, style: context.textStyle(AppText.row)),
          const SizedBox(height: AppSpace.sm),
        ],
        ...keyValueRows(row.fields),
      ],
    ),
  );
}
