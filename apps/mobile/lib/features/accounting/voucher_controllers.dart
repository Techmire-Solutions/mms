import 'dart:async';
import 'dart:math';

import 'package:get/get.dart';

import '../../core/network/api_exception.dart';
import '../../core/paging/paged_controller.dart';
import '../../core/utils/json.dart';
import 'account_models.dart';
import 'accounting_level.dart';
import 'books_controller.dart';
import 'voucher_models.dart';

class VouchersController extends PagedController<Voucher> {
  VouchersController(this._books);

  final BooksController _books;
  final Rx<VoucherFilter> filter = Rx(VoucherFilter.all);
  late final Worker _changes;

  @override
  void onInit() {
    super.onInit();
    _changes = ever(_books.changes, (_) => unawaited(refreshList()));
  }

  @override
  void onClose() {
    _changes.dispose();
    super.onClose();
  }

  void applyFilter(VoucherFilter value) {
    if (value == filter.value) return;
    filter.value = value;
    unawaited(reload());
  }

  @override
  Future<PageResult<Voucher>> fetchPage(PageRequest request) async {
    await _books.ready();
    return _books.repository.vouchers(request, filter: filter.value);
  }
}

/// One voucher with its lines, and what this person may do to it.
class VoucherController extends GetxController {
  VoucherController(this._books, this.id, [Voucher? known]) : voucher = Rxn(known);

  final BooksController _books;
  final String id;

  final Rxn<Voucher> voucher;
  final RxBool loaded = false.obs;
  final Rxn<Object> error = Rxn();
  final RxBool busy = false.obs;

  /// Draft vouchers may be unbalanced, and foreign ones need exchange rates from the web.
  bool get _isPlainDraft {
    final v = voucher.value;
    return loaded.value && v != null && v.isDraft && !v.isForeign(_books.currency);
  }

  bool get canEdit => _isPlainDraft && _books.access.draftsVouchers;
  bool get canPost =>
      loaded.value &&
      voucher.value!.isDraft &&
      voucher.value!.isBalanced &&
      _books.access.postsVouchers;
  bool get canDelete => loaded.value && voucher.value!.isDraft && _books.access.deletesDrafts;
  bool get canReverse =>
      loaded.value && voucher.value!.canBeReversed && _books.access.controlsBooks;

  @override
  void onInit() {
    super.onInit();
    unawaited(load());
  }

  Future<void> load() async {
    error.value = null;
    try {
      await _books.ready();
      voucher.value = await _books.repository.voucher(id);
      loaded.value = true;
    } on Exception catch (e) {
      error.value = e;
    }
  }

  Future<Object?> post() =>
      _change(() => _books.repository.saveVoucher({...voucher.value!.raw, 'status': 'posted'}));

  Future<Object?> delete() => _change(() => _books.repository.deleteDraft(id), reload: false);

  Future<Object?> reverse(DateTime date, String reason) =>
      _change(() => _books.repository.reverse(id, date: date, reason: reason));

  /// Returns the failure, or null once the server has the change.
  Future<Object?> _change(Future<void> Function() send, {bool reload = true}) async {
    if (busy.value) return const NetworkException();
    busy.value = true;
    Object? failure;
    try {
      await send();
      _books.changed();
    } on Exception catch (e) {
      failure = e;
    }
    // After a failure too: it often means the voucher moved on without this screen.
    if (reload) await load();
    busy.value = false;
    return failure;
  }
}

typedef VoucherTarget = ({VoucherKind kind, Voucher? draft, JournalTemplate? template});

class VoucherFormController extends GetxController {
  VoucherFormController(this.books, this.target);

  final BooksController books;
  final VoucherTarget target;

  /// Made once per form, so trying again after a lost answer is not a second voucher.
  final String _newId = newRecordId('je');
  final RxBool saving = false.obs;
  final RxBool loading = true.obs;
  final Rxn<Object> error = Rxn();

  @override
  void onInit() {
    super.onInit();
    unawaited(load());
  }

  Future<void> load() async {
    loading.value = true;
    error.value = null;
    try {
      await books.ready();
    } on Exception catch (e) {
      error.value = e;
    }
    loading.value = false;
  }

  Future<Object?> save({
    required bool post,
    required String date,
    required String ref,
    required String description,
    required List<DraftLine> lines,
    required String author,
  }) async {
    if (saving.value) return const NetworkException();
    saving.value = true;
    final Json base =
        target.draft?.raw ??
        {
          'id': _newId,
          'created_by': author,
          'tags': <String>[],
          'attachments': <String>[],
          'fiscal_year': '',
        };
    try {
      await books.repository.saveVoucher({
        ...base,
        'date': date,
        'ref': ref,
        'description': description,
        'status': post ? 'posted' : 'draft',
        'lines': [for (final line in lines) line.toJson()],
      });
      books.changed();
      return null;
    } on Exception catch (e) {
      return e;
    } finally {
      saving.value = false;
    }
  }
}

/// `je` or `a` and a random UUID, as the web app names new vouchers and accounts.
String newRecordId(String prefix, [Random? source]) => '$prefix${newUuid(source)}';

String newUuid([Random? source]) {
  final random = source ?? Random.secure();
  final bytes = List.generate(16, (_) => random.nextInt(256));
  bytes[6] = bytes[6] & 0x0F | 0x40;
  bytes[8] = bytes[8] & 0x3F | 0x80;
  final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-'
      '${hex.substring(16, 20)}-${hex.substring(20)}';
}
