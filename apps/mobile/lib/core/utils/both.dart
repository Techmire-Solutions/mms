/// Two requests at once. Fails with the first problem as it was thrown: a record's own
/// `.wait` wraps it in an `Error`, which `on Exception` does not catch.
Future<(A, B)> both<A, B>(Future<A> first, Future<B> second) async {
  await Future.wait([first, second]);
  return (await first, await second);
}
