import 'package:material_ui/material_ui.dart';

Color _hsl(double h, double s, double l) => HSLColor.fromAHSL(1, h, s / 100, l / 100).toColor();

/// Semantic colours, mirrored value for value from
/// `tooling/tailwind-config/theme.css`. Change them there first.
@immutable
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.background,
    required this.foreground,
    required this.card,
    required this.primary,
    required this.primaryForeground,
    required this.muted,
    required this.mutedForeground,
    required this.destructive,
    required this.destructiveForeground,
    required this.success,
    required this.warning,
    required this.info,
    required this.statusForeground,
    required this.border,
  });

  final Color background;
  final Color foreground;
  final Color card;
  final Color primary;
  final Color primaryForeground;
  final Color muted;
  final Color mutedForeground;
  final Color destructive;
  final Color destructiveForeground;
  final Color success;
  final Color warning;
  final Color info;

  /// Text on a solid success, warning, info or destructive fill.
  final Color statusForeground;
  final Color border;

  static final AppColors light = AppColors(
    background: _hsl(0, 0, 100),
    foreground: _hsl(0, 0, 4),
    card: _hsl(0, 0, 100),
    primary: _hsl(43, 84, 27),
    primaryForeground: _hsl(0, 0, 100),
    muted: _hsl(0, 0, 96),
    mutedForeground: _hsl(0, 0, 34),
    destructive: _hsl(0, 66, 45),
    destructiveForeground: _hsl(0, 0, 100),
    success: _hsl(142, 63, 28),
    warning: _hsl(32, 83, 32),
    info: _hsl(217, 83, 44),
    statusForeground: _hsl(0, 0, 100),
    border: _hsl(0, 0, 90),
  );

  static final AppColors dark = AppColors(
    background: _hsl(0, 0, 4),
    foreground: _hsl(0, 0, 98),
    card: _hsl(0, 0, 9),
    primary: _hsl(43, 70, 55),
    primaryForeground: _hsl(43, 30, 12),
    muted: _hsl(0, 0, 15),
    mutedForeground: _hsl(0, 0, 67),
    destructive: _hsl(0, 31, 63),
    destructiveForeground: _hsl(0, 30, 12),
    success: _hsl(142, 55, 42),
    warning: _hsl(32, 82, 46),
    info: _hsl(217, 70, 64),
    statusForeground: _hsl(0, 0, 4),
    border: _hsl(0, 0, 15),
  );

  /// Applies the madrasa's own brand colour when it stays readable, as the web app does.
  AppColors withBrand(Color? brand) {
    if (brand == null || contrastRatio(brand, background) < 4.5) return this;
    final onBrand = contrastRatio(brand, light.background) >= 4.5
        ? light.background
        : light.foreground;
    return copyWith(primary: brand, primaryForeground: onBrand);
  }

  @override
  AppColors copyWith({Color? primary, Color? primaryForeground}) => AppColors(
    background: background,
    foreground: foreground,
    card: card,
    primary: primary ?? this.primary,
    primaryForeground: primaryForeground ?? this.primaryForeground,
    muted: muted,
    mutedForeground: mutedForeground,
    destructive: destructive,
    destructiveForeground: destructiveForeground,
    success: success,
    warning: warning,
    info: info,
    statusForeground: statusForeground,
    border: border,
  );

  @override
  AppColors lerp(AppColors? other, double t) => other == null || t < 0.5 ? this : other;
}

/// WCAG contrast ratio between two opaque colours.
double contrastRatio(Color a, Color b) {
  final la = a.computeLuminance();
  final lb = b.computeLuminance();
  final light = la > lb ? la : lb;
  final dark = la > lb ? lb : la;
  return (light + 0.05) / (dark + 0.05);
}

/// Parses `#rgb` or `#rrggbb` from the branding endpoint.
Color? parseHexColor(String? value) {
  final hex = value?.trim().replaceFirst('#', '');
  if (hex == null || !RegExp(r'^([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$').hasMatch(hex)) {
    return null;
  }
  final full = hex.length == 3 ? hex.split('').map((c) => '$c$c').join() : hex;
  return Color(0xFF000000 | int.parse(full, radix: 16));
}

abstract final class AppSpace {
  static const double xs = 4;
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double page = 20;
  static const double xl = 24;
}

abstract final class AppRadius {
  static const double sm = 3;
  static const double md = 10;
  static const double lg = 12;
  static const double full = 999;
}

abstract final class AppSize {
  /// Smallest tappable edge anywhere in the app.
  static const double touch = 44;
  static const double control = 48;
}

abstract final class AppText {
  static const double detail = 13;
  static const double body = 14;
  static const double row = 15;
  static const double control = 16;
  static const double title = 18;
  static const double page = 24;
  static const double figure = 36;
}

extension AppThemeContext on BuildContext {
  AppColors get colors => Theme.of(this).extension<AppColors>()!;

  TextStyle textStyle(double size, {FontWeight weight = FontWeight.w400, Color? color}) =>
      TextStyle(fontSize: size, fontWeight: weight, color: color ?? colors.foreground);

  TextStyle get detailStyle => textStyle(AppText.detail, color: colors.mutedForeground);
}
