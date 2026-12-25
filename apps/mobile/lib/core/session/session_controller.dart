import 'dart:async';
import 'dart:convert';

import 'package:get/get.dart';

import '../network/api_client.dart';
import '../network/api_exception.dart';
import '../storage/key_value_store.dart';
import '../utils/json.dart';
import 'access_policy.dart';
import 'session_models.dart';

/// Who is signed in, to which madrasa, and what they may open.
class SessionController extends GetxController {
  SessionController({required this.api, required this._store});

  static SessionController get to => Get.find();

  static const _workspaceKey = 'mms.workspace';
  static const _userKey = 'mms.session.user';

  final ApiClient api;
  final KeyValueStore _store;

  final Rxn<Uri> workspace = Rxn();
  final Rx<Branding> branding = Rx(const Branding());
  final Rxn<AppUser> user = Rxn();
  final Rx<AccessPolicy> access = Rx(AccessPolicy.none);

  /// Emits when the server ends the session, so the app can return to sign-in.
  final StreamController<void> _ended = StreamController.broadcast();
  Stream<void> get ended => _ended.stream;

  bool get isSignedIn => user.value != null;

  /// Separates one person's cached data from another's on a shared phone.
  String get scope => '${workspace.value?.authority}|${user.value?.id}';

  @override
  void onInit() {
    super.onInit();
    api.onSessionEnded = () => unawaited(_expire());
  }

  @override
  void onClose() {
    unawaited(_ended.close());
    super.onClose();
  }

  Future<void> restore() async {
    await api.restore();
    final saved = _decode(await _store.read(_workspaceKey));
    final origin = Uri.tryParse(saved.str('origin'));
    if (origin == null || !origin.hasAuthority) return;
    _useWorkspace(origin, Branding.fromJson(saved.object('branding')));
    final session = _decode(await _store.read(_userKey));
    if (!api.hasSession || session.object('user').isEmpty) return;
    user.value = AppUser.fromJson(session.object('user'));
    access.value = AccessPolicy.fromJson(session.object('access'));
  }

  /// Checks that the address answers as an MMS workspace, then remembers it.
  Future<void> connect(Uri origin) async {
    final previous = api.origin;
    api.origin = origin;
    try {
      final response = await api.get('/api/workspace/public-branding');
      final found = Branding.fromJson(response.object('branding'));
      _useWorkspace(origin, found);
      await _store.write(
        _workspaceKey,
        jsonEncode({'origin': '$origin', 'branding': found.toJson()}),
      );
    } on Exception {
      api.origin = previous;
      rethrow;
    }
  }

  Future<SignInStep> signIn(String email, String password) async =>
      _advance(await api.post('/api/auth/login', {'email': email, 'password': password}));

  Future<SignInStep> verifyCode(String challengeId, String code) async =>
      _advance(await api.post('/api/auth/2fa/verify', {'challengeId': challengeId, 'code': code}));

  Future<SignInStep> _advance(Json response) async {
    if (response.flag('requires2FA')) {
      return NeedsCode(response.str('challengeId'));
    }
    final signedIn = response.object('user');
    final mustChange =
        response.flag('requirePasswordChange') || signedIn.flag('mustChangePassword');
    // The server refuses everything else until the password is changed.
    if (!mustChange) await loadAccess(AppUser.fromJson(signedIn));
    return SignedIn(mustChangePassword: mustChange);
  }

  /// Loads the module switches and role table that decide the tabs.
  Future<void> loadAccess([AppUser? signedIn]) async {
    final current = signedIn ?? user.value;
    if (current == null) return;
    final answer = await api.get('/api/module-access');
    final permissions = parsePermissions(answer);
    access.value = AccessPolicy(
      role: current.role,
      // Only people who manage users may read the role table, so it is the fallback.
      customRoles: permissions == null ? await _loadRoles() : const {},
      modules: parseModules(answer),
      permissions: permissions,
    );
    user.value = current;
    await _store.write(
      _userKey,
      jsonEncode({'user': current.toJson(), 'access': access.value.toJson()}),
    );
  }

  Future<RoleMatrix> _loadRoles() async {
    try {
      final config = await api.get('/api/users/config/composed');
      return parseRoles(config['workspaceRoles'] ?? config.object('settings')['workspaceRoles']);
    } on ApiException {
      return const {};
    }
  }

  Future<void> signOut() async {
    try {
      await api.post('/api/auth/logout');
    } on Exception {
      // The phone forgets the session either way.
    }
    await forgetUser();
  }

  Future<void> forgetUser() async {
    user.value = null;
    access.value = AccessPolicy.none;
    await api.clearSession();
    await _store.delete(_userKey);
  }

  Future<void> _expire() async {
    if (!isSignedIn) return;
    await forgetUser();
    if (!_ended.isClosed) _ended.add(null);
  }

  void _useWorkspace(Uri origin, Branding found) {
    api.origin = origin;
    workspace.value = origin;
    branding.value = found;
  }

  Json _decode(String? source) {
    if (source == null) return const {};
    try {
      return asJson(jsonDecode(source));
    } on FormatException {
      return const {};
    }
  }
}
