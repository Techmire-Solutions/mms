import 'access_policy.dart';

const _read = {'read'};
const _createRead = {'create', 'read'};
const _edit = {'create', 'read', 'update'};
const _keepBooks = {'create', 'read', 'update', 'delete'};

/// The phone's share of `DEFAULT_WORKSPACE_ROLES` in
/// `packages/contracts/src/auth/userRbacDefaultRoles.ts`, used until a workspace saves its
/// own role table.
const RoleMatrix defaultRoles = {
  'principal': {
    'dashboard': _read,
    'contacts': _edit,
    'students': _edit,
    'faculty': _edit,
    'sessions': _edit,
    'attendance': _edit,
    'enrollments': _edit,
    'hasanat': _edit,
    'examinations': _edit,
    'finance': _read,
    'accounting': _read,
    'messaging': _edit,
    'tasks': _edit,
  },
  'registrar': {
    'dashboard': _read,
    'contacts': _edit,
    'students': _edit,
    'faculty': _read,
    'sessions': _edit,
    'attendance': _read,
    'enrollments': _edit,
    'hasanat': _read,
    'examinations': _read,
    'messaging': _createRead,
    'tasks': _read,
  },
  'teacher': {
    'dashboard': _read,
    'students': {'read', 'update'},
    'faculty': {'read', 'update'},
    'enrollments': _edit,
    'sessions': _read,
    'attendance': _edit,
    'examinations': _edit,
    'hasanat': _edit,
    'messaging': _createRead,
    'tasks': _read,
  },
  'assistant_teacher': {
    'dashboard': _read,
    'students': _read,
    'faculty': _read,
    'sessions': _read,
    'attendance': _createRead,
    'enrollments': _read,
    'hasanat': _read,
    'messaging': _read,
    'tasks': _read,
  },
  'librarian': {'dashboard': _read, 'students': _read, 'sessions': _read, 'messaging': _read},
  'accountant': {
    'dashboard': _read,
    'finance': _keepBooks,
    'accounting': {..._keepBooks, 'post'},
    'students': _read,
    'enrollments': _read,
    'contacts': _read,
    'messaging': _read,
  },
  'auditor': {
    'dashboard': _read,
    'contacts': _read,
    'students': _read,
    'faculty': _read,
    'sessions': _read,
    'attendance': _read,
    'enrollments': _read,
    'hasanat': _read,
    'examinations': _read,
    'finance': _read,
    'accounting': _read,
    'messaging': _read,
    'tasks': _read,
  },
};
