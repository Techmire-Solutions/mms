import '../utils/json.dart';

class AppUser {
  const AppUser({required this.id, required this.name, required this.email, required this.role});

  factory AppUser.fromJson(Json json) => AppUser(
    id: json.str('id'),
    name: json.str('name'),
    email: json.str('email'),
    role: json.str('role'),
  );

  final String id;
  final String name;
  final String email;
  final String role;

  String get firstName => name.split(RegExp(r'\s+')).first;

  Json toJson() => {'id': id, 'name': name, 'email': email, 'role': role};
}

class Branding {
  const Branding({this.name = '', this.primaryColor = ''});

  factory Branding.fromJson(Json json) =>
      Branding(name: json.str('madrasaName'), primaryColor: json.str('primaryColor'));

  final String name;
  final String primaryColor;

  Json toJson() => {'madrasaName': name, 'primaryColor': primaryColor};
}

/// What a sign-in attempt needs next.
sealed class SignInStep {
  const SignInStep();
}

class SignedIn extends SignInStep {
  const SignedIn({required this.mustChangePassword});

  final bool mustChangePassword;
}

class NeedsCode extends SignInStep {
  const NeedsCode(this.challengeId);

  final String challengeId;
}
