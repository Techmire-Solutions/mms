import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mms_mobile/core/utils/json.dart';

typedef Reply = ({int status, Object? body, Map<String, String> headers});

Reply ok(Object? body, {Map<String, String> headers = const {}}) =>
    (status: 200, body: body, headers: headers);

Reply refuse(int status, String type, {String message = ''}) =>
    (status: status, body: {'type': type, 'message': message}, headers: const {});

/// Answers requests from a table of `METHOD /path` handlers and keeps what was asked.
class FakeServer {
  final Map<String, Future<Reply> Function(http.Request request)> handlers = {};
  final List<http.Request> requests = [];

  /// Throws like a phone with no signal while true.
  bool offline = false;

  void on(String route, Reply Function(http.Request request) handler) =>
      handlers[route] = (request) async => handler(request);

  int count(String route) => requests.where((r) => '${r.method} ${r.url.path}' == route).length;

  Json bodyOf(String route) =>
      asJson(jsonDecode(requests.lastWhere((r) => '${r.method} ${r.url.path}' == route).body));

  /// The one record in a `/bulk` save, which sends a list.
  Json recordOf(String route) {
    final last = requests.lastWhere((r) => '${r.method} ${r.url.path}' == route);
    return asJson((jsonDecode(last.body) as List).single);
  }

  late final http.Client client = MockClient((request) async {
    requests.add(request);
    if (offline) throw http.ClientException('offline');
    final handler = handlers['${request.method} ${request.url.path}'];
    final reply = handler == null ? refuse(404, 'not_found') : await handler(request);
    return http.Response.bytes(
      utf8.encode(jsonEncode(reply.body)),
      reply.status,
      headers: {'content-type': 'application/json', ...reply.headers},
    );
  });
}

/// Cookies as the server sets them at sign-in.
const signedInCookies = {
  'set-cookie':
      'mms_access=a1; Path=/; HttpOnly,'
      'mms_refresh=r1; Path=/api/auth/refresh; HttpOnly,'
      'csrf_token=c1; Path=/',
};
