import '../utils/json.dart';

/// A request the server answered with an error envelope (`{type, message, details}`).
class ApiException implements Exception {
  const ApiException({
    required this.status,
    required this.type,
    required this.message,
    this.body = const {},
    this.retryAfter,
  });

  final int status;
  final String type;
  final String message;
  final Json body;
  final Duration? retryAfter;

  bool get isForbidden => status == 403;
  bool get isRateLimited => status == 429;

  @override
  String toString() => 'ApiException($status, $type)';
}

/// No usable answer from the server: offline, timed out, or not an MMS address.
class NetworkException implements Exception {
  const NetworkException();

  @override
  String toString() => 'NetworkException';
}

/// The sign-in is over and cannot be renewed.
class SessionEndedException implements Exception {
  const SessionEndedException();

  @override
  String toString() => 'SessionEndedException';
}
