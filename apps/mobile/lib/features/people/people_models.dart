import '../../core/utils/json.dart';

class Student {
  const Student({
    required this.id,
    required this.name,
    required this.grNumber,
    required this.status,
    this.gender = '',
    this.dob = '',
    this.phone = '',
    this.email = '',
    this.city = '',
    this.fatherName = '',
    this.guardianName = '',
    this.joined = '',
  });

  factory Student.fromJson(Json json) => Student(
    id: json.str('id'),
    name: json.str('name'),
    grNumber: json.str('grNumber'),
    status: json.str('status'),
    gender: json.str('gender'),
    dob: json.str('dob'),
    phone: json.str('phone'),
    email: json.str('email'),
    city: json.str('city'),
    fatherName: json.str('fatherName'),
    guardianName: json.str('guardianName'),
    joined: json.str('registeredDate'),
  );

  final String id;
  final String name;
  final String grNumber;
  final String status;
  final String gender;
  final String dob;
  final String phone;
  final String email;
  final String city;
  final String fatherName;
  final String guardianName;
  final String joined;
}

class Contact {
  const Contact({
    required this.id,
    required this.name,
    required this.phones,
    required this.emails,
    required this.tags,
    this.gender = '',
    this.address = '',
  });

  factory Contact.fromJson(Json json) => Contact(
    id: json.str('id'),
    name: json.str('name'),
    phones: [
      for (final phone in json.list('phones'))
        if (_phoneText(phone).isNotEmpty) (label: phone.str('label'), value: _phoneText(phone)),
    ],
    emails: [
      for (final email in json.list('emails'))
        if (email.str('address').isNotEmpty)
          (label: email.str('label'), value: email.str('address')),
    ],
    tags: {...json.strings('systemTags'), ...json.strings('tags')}.toList(),
    gender: json.str('gender'),
    address: json
        .list('addresses')
        .map(_addressText)
        .firstWhere((a) => a.isNotEmpty, orElse: () => ''),
  );

  final String id;
  final String name;
  final List<({String label, String value})> phones;
  final List<({String label, String value})> emails;
  final List<String> tags;
  final String gender;
  final String address;

  String get phone => phones.isEmpty ? '' : phones.first.value;

  static String _phoneText(Json phone) {
    final number = phone.str('number');
    final code = phone.str('countryCode');
    if (number.isEmpty || number.startsWith('+') || !code.startsWith('+')) {
      return number;
    }
    return '$code${number.replaceFirst(RegExp('^0+'), '')}';
  }

  static String _addressText(Json address) => [
    for (final key in const ['line1', 'city', 'state', 'country']) address.str(key),
  ].where((part) => part.isNotEmpty).join(', ');
}

class StaffMember {
  const StaffMember({
    required this.id,
    required this.name,
    required this.designation,
    required this.department,
    required this.status,
    this.specialization = '',
    this.phone = '',
    this.email = '',
    this.employeeId = '',
  });

  factory StaffMember.fromJson(Json json) => StaffMember(
    id: json.str('id'),
    name: json.str('name'),
    designation: json.str('designation'),
    department: json.str('department'),
    status: json.str('status'),
    specialization: json.str('specialization'),
    phone: json.str('phone'),
    email: json.str('email'),
    employeeId: json.str('employeeId'),
  );

  final String id;
  final String name;
  final String designation;
  final String department;
  final String status;
  final String specialization;
  final String phone;
  final String email;
  final String employeeId;
}

/// What a student's profile shows beyond the directory record.
class StudentSummary {
  const StudentSummary({this.className = '', this.present = 0, this.total = 0});

  final String className;
  final int present;
  final int total;
}
