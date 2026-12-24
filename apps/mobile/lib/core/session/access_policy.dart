import '../utils/json.dart';
import 'default_roles.dart';

/// What the signed-in person may open. Mirrors `roleHasPermission` and the module gate in
/// `@mms/contracts`; it only decides what to show, and the server still checks every call.
class AccessPolicy {
  const AccessPolicy({required this.role, required this.customRoles, required this.modules});

  factory AccessPolicy.fromJson(Json json) => AccessPolicy(
    role: json.str('role'),
    customRoles: parseRoles(json['customRoles']),
    modules: json.strings('modules').toSet(),
  );

  static const none = AccessPolicy(role: '', customRoles: {}, modules: {});

  final String role;
  final RoleMatrix customRoles;
  final Set<String> modules;

  static const _unrestricted = {'admin', 'super_admin', 'super_user', 'owner'};

  static String normalizeRole(String role) =>
      role.trim().toLowerCase().replaceAll(RegExp(r'[\s-]+'), '_');

  Json toJson() => {
    'role': role,
    'modules': modules.toList(),
    'customRoles': [
      for (final MapEntry(:key, :value) in customRoles.entries)
        {
          'id': key,
          'permissions': value.map((module, actions) => MapEntry(module, actions.toList())),
        },
    ],
  };

  bool _granted(String module, Set<String> actions) {
    final slug = normalizeRole(role);
    if (_unrestricted.contains(slug)) return true;
    final matrix = customRoles[slug] ?? defaultRoles[slug == 'staff' ? 'teacher' : slug];
    return matrix?[module]?.any(actions.contains) ?? false;
  }

  /// Both gates: the workspace has the module, and the role holds the action. The gate id
  /// and the RBAC id differ for two modules (`enrollment`/`enrollments`, and examinations).
  bool canRead(AppModule module) =>
      modules.contains(module.gate) && _granted(module.rbac, const {'read'});

  bool canWrite(AppModule module) =>
      modules.contains(module.gate) && _granted(module.rbac, const {'create', 'update'});
}

enum AppModule {
  dashboard('dashboard', 'dashboard'),
  contacts('contacts', 'contacts'),
  students('students', 'students'),
  faculty('faculty', 'faculty'),
  sessions('sessions', 'sessions'),
  attendance('attendance', 'attendance'),
  enrollments('enrollment', 'enrollments'),
  examinations('examination', 'examinations'),
  hasanat('hasanat', 'hasanat'),
  finance('finance', 'finance'),
  messaging('messaging', 'messaging'),
  tasks('tasks', 'tasks');

  const AppModule(this.gate, this.rbac);

  final String gate;
  final String rbac;
}

/// role id → module → actions
typedef RoleMatrix = Map<String, Map<String, Set<String>>>;

RoleMatrix parseRoles(Object? roles) => {
  for (final role in asJsonList(roles))
    if (role.str('id').isNotEmpty)
      AccessPolicy.normalizeRole(role.str('id')): role
          .object('permissions')
          .map(
            (module, actions) =>
                MapEntry(module, {if (actions is List) ...actions.map((a) => '$a')}),
          ),
};

/// Reads `GET /api/module-access`: a module counts only when granted and switched on.
Set<String> parseModules(Json response) => {
  for (final MapEntry(:key, :value) in response.object('modules').entries)
    if (asJson(value).flag('granted') && asJson(value).flag('enabled')) key,
};
