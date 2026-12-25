abstract final class Routes {
  static const connect = '/connect';
  static const signIn = '/sign-in';
  static const code = '/sign-in/code';
  static const forgotPassword = '/forgot-password';
  static const changePassword = '/change-password';
  static const shell = '/home';
  static const roster = '/roster';
  static const student = '/student';
  static const contact = '/contact';
  static const staff = '/staff';
  static const invoice = '/invoice';
  static const payment = '/payment';
  static const tasks = '/tasks';
  static const newTask = '/tasks/new';
  static const notifications = '/notifications';
  static const records = '/records';
  static const settings = '/settings';

  // The accounts app only.
  static const voucher = '/voucher';
  static const voucherForm = '/voucher/form';
  static const ledger = '/ledger';
  static const accountForm = '/account/form';
  static const report = '/report';
  static const periods = '/periods';
}
