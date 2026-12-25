import 'package:get/get.dart';

import '../../core/session/access_policy.dart';

/// How far someone may go in the books. The server checks every call again.
enum AccountingLevel {
  none,
  viewer,
  preparer,
  poster,
  controller;

  static AccountingLevel of(AccessPolicy access) {
    if (!access.canRead(AppModule.accounting)) return none;
    if (access.canManage(AppModule.accounting)) return controller;
    if (!access.canWrite(AppModule.accounting)) return viewer;
    return access.canPost(AppModule.accounting) ? poster : preparer;
  }

  String get label => 'level.$name'.tr;
}

/// The separate rights behind the levels. A madrasa can mix them in a role of its own, so
/// buttons follow these and never the level's name.
extension BooksAccess on AccessPolicy {
  bool get seesBooks => canRead(AppModule.accounting);
  bool get seesFees => canRead(AppModule.finance);
  bool get draftsVouchers => canWrite(AppModule.accounting);

  /// Saving a voucher as final is a save, so it needs both rights.
  bool get postsVouchers => draftsVouchers && canPost(AppModule.accounting);
  bool get deletesDrafts => canDelete(AppModule.accounting);
  bool get controlsBooks => canManage(AppModule.accounting);
}
