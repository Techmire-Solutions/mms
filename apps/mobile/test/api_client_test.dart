import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:mms_mobile/core/network/api_client.dart';
import 'package:mms_mobile/core/network/api_exception.dart';
import 'package:mms_mobile/core/storage/key_value_store.dart';

import 'support/fake_server.dart';

void main() {
  late FakeServer server;
  late MemoryStore store;
  late ApiClient api;

  setUp(() async {
    server = FakeServer()
      ..on(
        'POST /api/auth/login',
        (_) => ok({'user': <String, Object?>{}}, headers: signedInCookies),
      );
    store = MemoryStore();
    api = ApiClient(store: store, client: server.client)
      ..origin = Uri.parse('https://noor.mms.test');
    await api.post('/api/auth/login', {});
  });

  test('sends the session on reads and the CSRF token on writes', () async {
    server
      ..on('GET /api/tasks', (_) => ok({}))
      ..on('POST /api/tasks', (_) => ok({}));
    await api.get('/api/tasks', query: {'search': '', 'page': 1});
    await api.post('/api/tasks', {'title': 'x'});

    final [_, read, write] = server.requests;
    expect(read.url.query, 'page=1');
    expect(read.headers['cookie'], contains('mms_access=a1'));
    expect(read.headers['cookie'], isNot(contains('mms_refresh')));
    expect(read.headers['x-csrf-token'], isNull);
    expect(write.headers['x-csrf-token'], 'c1');
    expect(write.followRedirects, isFalse);
  });

  test('renews an expired session once for requests that fail together', () async {
    var renewed = false;
    final gate = Completer<void>();
    server.handlers['POST /api/auth/refresh'] = (request) async {
      expect(request.headers['cookie'], contains('mms_refresh=r1'));
      await gate.future;
      renewed = true;
      return ok({}, headers: {'set-cookie': 'mms_access=a2; Path=/'});
    };
    for (final path in ['tasks', 'students', 'contacts']) {
      server.on(
        'GET /api/$path',
        (_) => renewed ? ok({'path': path}) : refuse(401, 'auth_required'),
      );
    }
    final all = Future.wait([
      for (final path in ['tasks', 'students', 'contacts']) api.get('/api/$path'),
    ]);
    await Future<void>.delayed(Duration.zero);
    gate.complete();

    expect((await all).map((r) => r['path']), ['tasks', 'students', 'contacts']);
    expect(server.count('POST /api/auth/refresh'), 1);
    expect(server.requests.last.headers['cookie'], contains('mms_access=a2'));
  });

  test('ends the session when the server revoked it, without trying to renew', () async {
    var ended = 0;
    api.onSessionEnded = () => ended++;
    server.on('GET /api/tasks', (_) => refuse(401, 'session_revoked'));

    await expectLater(api.get('/api/tasks'), throwsA(isA<SessionEndedException>()));
    expect(ended, 1);
    expect(server.count('POST /api/auth/refresh'), 0);
  });

  test('a network failure while renewing keeps the person signed in', () async {
    var ended = 0;
    api.onSessionEnded = () => ended++;
    server
      ..on('GET /api/tasks', (_) => refuse(401, 'auth_required'))
      ..handlers['POST /api/auth/refresh'] = (_) async => throw TimeoutException('slow');

    await expectLater(api.get('/api/tasks'), throwsA(isA<NetworkException>()));
    expect(ended, 0);
    expect(api.hasSession, isTrue);
  });

  test('wrong credentials are an answer, not an ended session', () async {
    server.on('POST /api/auth/login', (_) => refuse(401, 'invalid_credentials'));
    await expectLater(
      api.post('/api/auth/login', {}),
      throwsA(isA<ApiException>().having((e) => e.type, 'type', 'invalid_credentials')),
    );
    expect(server.count('POST /api/auth/refresh'), 0);
  });

  test('a restart picks the session up again, and signing out removes it', () async {
    final restarted = ApiClient(store: store, client: server.client);
    await restarted.restore();
    expect(restarted.hasSession, isTrue);

    await restarted.clearSession();
    expect(store.values, isEmpty);
    expect(restarted.hasSession, isFalse);
  });
}
