/// Tolerant readers for API payloads: a missing or oddly typed field becomes a safe
/// default instead of crashing a list.
typedef Json = Map<String, dynamic>;

Json asJson(Object? value) => value is Map ? value.map((key, v) => MapEntry('$key', v)) : const {};

List<Json> asJsonList(Object? value) =>
    value is List ? value.whereType<Map<Object?, Object?>>().map(asJson).toList() : const [];

extension JsonRead on Json {
  String str(String key) => switch (this[key]) {
    null => '',
    final String s => s.trim(),
    final Object other => '$other',
  };

  num number(String key) => switch (this[key]) {
    final num n => n,
    final String s => num.tryParse(s) ?? 0,
    _ => 0,
  };

  int integer(String key) => number(key).toInt();

  bool flag(String key) => this[key] == true;

  Json object(String key) => asJson(this[key]);

  List<Json> list(String key) => asJsonList(this[key]);

  List<String> strings(String key) => switch (this[key]) {
    final List<dynamic> l => l.map((e) => '$e'.trim()).where((e) => e.isNotEmpty).toList(),
    _ => const [],
  };
}
