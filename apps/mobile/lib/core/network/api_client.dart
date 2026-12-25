import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config/app_config.dart';
import '../storage/key_value_store.dart';
import '../utils/json.dart';
import 'api_exception.dart';
import 'cookie_jar.dart';

/// The only place that talks HTTP.
///
/// It behaves like the web app's client: cookie session, `X-CSRF-Token` on writes, and
/// one shared refresh when the access cookie expires. Refresh tokens rotate and a reused
/// one revokes every session, so two refreshes must never run at once.
class ApiClient {
  ApiClient({required this._store, http.Client? client}) : _client = client ?? http.Client();

  static const _cookieKey = 'mms.session.cookies';
  static const _endedTypes = {
    'session_idle_expired',
    'session_absolute_expired',
    'session_revoked',
  };

  final KeyValueStore _store;
  final http.Client _client;

  Uri? origin;
  CookieJar _jar = CookieJar();
  Future<void>? _refreshing;
  int _sessionEpoch = 0;

  /// Called once when the server says the sign-in is over.
  void Function()? onSessionEnded;

  bool get hasSession => _jar.canRefresh;

  Future<void> restore() async => _jar = CookieJar.decode(await _store.read(_cookieKey));

  Future<void> clearSession() async {
    _sessionEpoch++;
    _jar.clear();
    await _store.delete(_cookieKey);
  }

  Future<Json> get(String path, {Map<String, Object?> query = const {}}) async =>
      asJson(await getRaw(path, query: query));

  /// For the few endpoints that answer with a bare array.
  Future<Object?> getRaw(String path, {Map<String, Object?> query = const {}}) =>
      _send('GET', path, query: query);

  Future<Json> post(String path, [Object? body]) async =>
      asJson(await _send('POST', path, body: body ?? const <String, Object?>{}));

  Future<Json> put(String path, Object body) async => asJson(await _send('PUT', path, body: body));

  Future<Json> patch(String path, Object body) async =>
      asJson(await _send('PATCH', path, body: body));

  Future<Json> delete(String path) async =>
      asJson(await _send('DELETE', path, body: const <String, Object?>{}));

  Future<Object?> _send(
    String method,
    String path, {
    Map<String, Object?> query = const {},
    Object? body,
  }) async {
    final epoch = _sessionEpoch;
    final first = await _exchange(method, path, query, body);
    if (first.statusCode != 401 || _isAuthEntry(path)) return _decode(first);

    final type = asJson(_json(first)).str('type');
    if (_endedTypes.contains(type) || !_jar.canRefresh) _endSession();
    // Another request may have renewed the session while this one was in flight.
    if (epoch == _sessionEpoch) await _refreshOnce();
    final second = await _exchange(method, path, query, body);
    if (second.statusCode == 401) _endSession();
    return _decode(second);
  }

  /// A 401 from these means wrong credentials, not an expired session.
  bool _isAuthEntry(String path) =>
      path.startsWith('/api/auth/') &&
      !path.startsWith('/api/auth/session') &&
      !path.startsWith('/api/auth/profile');

  Never _endSession() {
    onSessionEnded?.call();
    throw const SessionEndedException();
  }

  Future<void> _refreshOnce() => _refreshing ??= _refresh().whenComplete(() => _refreshing = null);

  Future<void> _refresh() async {
    final response = await _exchange('POST', CookieJar.refreshPath, const {}, const {});
    if (response.statusCode == 401 || response.statusCode == 403) _endSession();
    if (response.statusCode >= 400) _decode(response);
    _sessionEpoch++;
  }

  Future<http.Response> _exchange(
    String method,
    String path,
    Map<String, Object?> query,
    Object? body,
  ) async {
    final base = origin;
    if (base == null) throw const NetworkException();
    final params = {
      for (final MapEntry(:key, :value) in query.entries)
        if (value != null && '$value'.isNotEmpty) key: '$value',
    };
    final uri = base.replace(path: path, queryParameters: params.isEmpty ? null : params);
    // Redirects are refused so session cookies cannot follow one to another host.
    final request = http.Request(method, uri)..followRedirects = false;
    request.headers['accept'] = 'application/json';
    final cookies = _jar.headerFor(path);
    if (cookies.isNotEmpty) request.headers['cookie'] = cookies;
    if (method != 'GET') {
      final csrf = _jar.csrfToken;
      if (csrf != null) request.headers['x-csrf-token'] = csrf;
      request.headers['content-type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    final http.Response response;
    try {
      response = await _client
          .send(request)
          .then(http.Response.fromStream)
          .timeout(AppConfig.requestTimeout);
    } on Exception {
      throw const NetworkException();
    }
    final setCookies = response.headersSplitValues['set-cookie'];
    if (setCookies != null && _jar.absorb(setCookies)) {
      await _store.write(_cookieKey, _jar.encode());
    }
    return response;
  }

  Object? _json(http.Response response) {
    try {
      return jsonDecode(utf8.decode(response.bodyBytes));
    } on FormatException {
      return null;
    }
  }

  Object? _decode(http.Response response) {
    if (response.statusCode == 204) return const <String, dynamic>{};
    final body = _json(response);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      // A web page instead of JSON means the address is not an MMS workspace.
      if (body == null) throw const NetworkException();
      return body;
    }
    if (body == null) throw const NetworkException();
    final envelope = asJson(body);
    final retry = int.tryParse(response.headers['retry-after'] ?? '');
    throw ApiException(
      status: response.statusCode,
      type: envelope.str('type'),
      message: envelope.str('message'),
      body: envelope,
      retryAfter: retry == null ? null : Duration(seconds: retry),
    );
  }
}
