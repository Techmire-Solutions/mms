import 'dart:convert';

/// Just enough of a cookie jar for the MMS session: the server scopes the refresh
/// cookie to its own path, so it must never travel with ordinary requests.
class CookieJar {
  CookieJar([Map<String, StoredCookie>? cookies]) : _cookies = {...?cookies};

  factory CookieJar.decode(String? source) {
    if (source == null) return CookieJar();
    try {
      final map = jsonDecode(source) as Map<String, dynamic>;
      return CookieJar(
        map.map((name, value) {
          final pair = value as List<dynamic>;
          return MapEntry(name, StoredCookie('${pair[0]}', '${pair[1]}'));
        }),
      );
    } on Object {
      return CookieJar();
    }
  }

  static const csrfCookie = 'csrf_token';
  static const refreshPath = '/api/auth/refresh';

  final Map<String, StoredCookie> _cookies;

  bool get isEmpty => _cookies.isEmpty;

  String? get csrfToken => _cookies[csrfCookie]?.value;

  bool get canRefresh => _cookies.values.any((c) => c.path == refreshPath);

  String encode() => jsonEncode(_cookies.map((k, c) => MapEntry(k, [c.value, c.path])));

  void clear() => _cookies.clear();

  /// Applies `Set-Cookie` headers. Returns whether anything changed.
  bool absorb(Iterable<String> headers) {
    var changed = false;
    for (final header in headers) {
      final parts = header.split(';');
      final separator = parts.first.indexOf('=');
      if (separator <= 0) continue;
      final name = parts.first.substring(0, separator).trim();
      final value = parts.first.substring(separator + 1).trim();
      var path = '/';
      var expired = value.isEmpty;
      for (final attribute in parts.skip(1)) {
        final pair = attribute.trim().split('=');
        final key = pair.first.toLowerCase();
        final content = pair.length > 1 ? pair.sublist(1).join('=') : '';
        if (key == 'path' && content.startsWith('/')) path = content;
        if (key == 'max-age' && (int.tryParse(content) ?? 1) <= 0) {
          expired = true;
        }
      }
      if (expired) {
        changed = _cookies.remove(name) != null || changed;
      } else {
        _cookies[name] = StoredCookie(value, path);
        changed = true;
      }
    }
    return changed;
  }

  String headerFor(String requestPath) => _cookies.entries
      .where((e) => e.value.matches(requestPath))
      .map((e) => '${e.key}=${e.value.value}')
      .join('; ');
}

class StoredCookie {
  const StoredCookie(this.value, this.path);

  final String value;
  final String path;

  bool matches(String requestPath) =>
      path == '/' || requestPath == path || requestPath.startsWith('$path/');
}
