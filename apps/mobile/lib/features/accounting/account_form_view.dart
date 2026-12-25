import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_choices.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_leave_guard.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import 'account_controllers.dart';
import 'account_models.dart';

class AccountFormView extends StatefulWidget {
  const AccountFormView({super.key});

  @override
  State<AccountFormView> createState() => _AccountFormViewState();
}

class _AccountFormViewState extends State<AccountFormView> {
  final AccountFormController _controller = Get.find();
  Account? get _account => _controller.account;
  List<Account> get _others => [
    for (final a in _controller.books.chart.value.accounts)
      if (a.id != _account?.id) a,
  ];

  late final TextEditingController _code = TextEditingController(text: _account?.code);
  late final TextEditingController _name = TextEditingController(text: _account?.name);
  late final TextEditingController _about = TextEditingController(text: _account?.description);
  late AccountType _type = _account?.type ?? AccountType.expense;
  late String _group = _account?.subtype ?? _groups.first;
  late bool _active = _account?.isActive ?? true;
  Map<String, String> _problems = const {};
  Object? _failure;

  /// Groups this madrasa already uses for the kind, so reports keep one name for each.
  List<String> get _groups {
    final used = {
      for (final a in _controller.books.chart.value.accounts)
        if (a.type == _type && a.subtype.isNotEmpty) a.subtype,
    };
    return used.isEmpty ? [_type.firstGroup] : used.toList();
  }

  @override
  void dispose() {
    _code.dispose();
    _name.dispose();
    _about.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final code = latinDigits(_code.text.trim());
    final name = _name.text.trim();
    final problems = {
      if (code.isEmpty)
        'code': 'form.required'.tr
      else if (_others.any((a) => a.code == code))
        'code': 'books.codeTaken'.tr,
      if (name.isEmpty) 'name': 'form.required'.tr,
    };
    setState(() {
      _problems = problems;
      _failure = null;
    });
    if (problems.isNotEmpty) return;
    final failure = await _controller.save(
      code: code,
      name: name,
      type: _type,
      subtype: _group,
      description: _about.text.trim(),
      isActive: _active,
    );
    if (!mounted) return;
    if (failure != null) {
      setState(() => _failure = failure);
      return;
    }
    showToast('books.accountSaved'.tr);
    Navigator.of(context).pop();
  }

  bool get _edited =>
      _code.text != (_account?.code ?? '') ||
      _name.text != (_account?.name ?? '') ||
      _about.text != (_account?.description ?? '') ||
      _active != (_account?.isActive ?? true) ||
      (_account != null && (_type != _account!.type || _group != _account!.subtype));

  @override
  Widget build(BuildContext context) => AppLeaveGuard(
    edited: () => _edited,
    changes: Listenable.merge([_code, _name, _about]),
    child: AppPage(
      title: _account == null ? 'books.newAccount'.tr : 'books.editAccount'.tr,
      footer: Obx(
        () => AppButton(label: 'action.save'.tr, busy: _controller.saving.value, onPressed: _save),
      ),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.sm, AppSpace.page, AppSpace.xl),
        children: [
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: AppSpace.lg,
            children: _fields(),
          ),
        ],
      ),
    ),
  );

  List<Widget> _fields() => [
    if (_failure != null)
      AppNotice(
        icon: LucideIcons.triangleAlert,
        tone: AppTone.danger,
        title: 'books.accountNotSaved'.tr,
        text: errorText(_failure!),
      ),
    // Changing the kind of an account in use would move past figures between reports.
    if (_account == null)
      AppFieldFrame(
        label: 'books.kindOfAccount'.tr,
        child: AppChoiceGrid<AccountType>(
          choices: [
            for (final type in AccountType.values)
              (value: type, label: 'books.type.${type.name}'.tr),
          ],
          selected: _type,
          onSelected: (type) => setState(() {
            _type = type;
            _group = _groups.first;
          }),
        ),
      ),
    AppTextField(
      label: 'books.code'.tr,
      controller: _code,
      forceLtr: true,
      maxLength: 20,
      keyboardType: TextInputType.number,
      error: _problems['code'],
    ),
    AppTextField(
      label: 'books.name'.tr,
      controller: _name,
      maxLength: 120,
      error: _problems['name'],
    ),
    AppPickerField(
      label: 'books.group'.tr,
      value: _group,
      onTap: () async {
        final picked = await showAppPicker<String>(
          title: 'books.group'.tr,
          selected: _group,
          choices: [for (final group in _groups) (value: group, label: group)],
        );
        if (picked != null) setState(() => _group = picked);
      },
    ),
    AppTextField(label: 'form.noteOptional'.tr, controller: _about, maxLines: 2, maxLength: 500),
    if (_account != null)
      AppFieldFrame(
        label: 'books.accountState'.tr,
        help: 'books.accountStateHelp'.tr,
        child: AppChoiceGrid<bool>(
          columns: 2,
          choices: [
            (value: true, label: 'status.active'.tr),
            (value: false, label: 'status.inactive'.tr),
          ],
          selected: _active,
          onSelected: (value) => setState(() => _active = value),
        ),
      ),
  ];
}
