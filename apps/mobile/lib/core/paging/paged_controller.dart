import 'dart:async';

import 'package:get/get.dart';

import '../config/app_config.dart';
import '../utils/json.dart';

class PageResult<T> {
  const PageResult({required this.items, required this.total, required this.hasMore});

  factory PageResult.fromJson(Json json, String key, T Function(Json) parse) => PageResult(
    items: json.list(key).map(parse).toList(),
    total: json.integer('total'),
    hasMore: json.flag('hasMore'),
  );

  final List<T> items;
  final int total;
  final bool hasMore;
}

typedef PageRequest = ({int page, int limit, String search});

/// Server-paged list with search. Filters live in the subclass and call [reload].
abstract class PagedController<T> extends GetxController {
  final RxList<T> items = <T>[].obs;
  final RxBool loading = false.obs;
  final RxBool loadingMore = false.obs;
  final RxInt total = 0.obs;
  final Rxn<Object> error = Rxn();
  final RxString search = ''.obs;

  Timer? _debounce;
  int _page = 0;
  int _generation = 0;
  bool _hasMore = false;

  bool get hasMore => _hasMore;

  Future<PageResult<T>> fetchPage(PageRequest request);

  @override
  void onInit() {
    super.onInit();
    unawaited(reload());
  }

  @override
  void onClose() {
    _debounce?.cancel();
    super.onClose();
  }

  void searchFor(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (value.trim() == search.value) return;
      search.value = value.trim();
      unawaited(reload());
    });
  }

  /// Starts again from page one. Older answers still in flight are ignored.
  Future<void> reload({bool keepItems = false}) async {
    final generation = ++_generation;
    _page = 0;
    _hasMore = false;
    error.value = null;
    loadingMore.value = false;
    if (!keepItems) items.clear();
    loading.value = true;
    await _load(generation);
    if (generation == _generation) loading.value = false;
  }

  Future<void> refreshList() => reload(keepItems: true);

  Future<void> loadMore() async {
    if (loading.value || loadingMore.value || !_hasMore) return;
    loadingMore.value = true;
    final generation = _generation;
    await _load(generation);
    if (generation == _generation) loadingMore.value = false;
  }

  Future<void> _load(int generation) async {
    try {
      final result = await fetchPage((
        page: _page + 1,
        limit: AppConfig.pageSize,
        search: search.value,
      ));
      if (generation != _generation) return;
      if (_page == 0) {
        items.assignAll(result.items);
      } else {
        items.addAll(result.items);
      }
      _page++;
      total.value = result.total;
      _hasMore = result.hasMore;
      error.value = null;
    } on Exception catch (e) {
      if (generation != _generation) return;
      _hasMore = false;
      error.value = e;
    }
  }
}
