import 'package:material_ui/material_ui.dart';

import 'app_tokens.dart';

/// Script-specific type, matching the font stacks the web app loads.
({String family, double height}) fontFor(String languageCode) => switch (languageCode) {
  'ur' => (family: 'NotoNastaliqUrdu', height: 1.9),
  'ar' => (family: 'ReadexPro', height: 1.5),
  'fa' => (family: 'Vazirmatn', height: 1.5),
  _ => (family: 'Geist', height: 1.4),
};

ThemeData buildAppTheme({
  required Brightness brightness,
  required String languageCode,
  Color? brand,
}) {
  final colors = (brightness == Brightness.dark ? AppColors.dark : AppColors.light).withBrand(
    brand,
  );
  final font = fontFor(languageCode);
  // Geist first keeps Latin digits and codes identical in every language. The last two cover
  // Arabic-script names inside an English screen.
  final base = TextStyle(
    fontFamily: 'Geist',
    fontFamilyFallback: [font.family, 'Vazirmatn', 'ReadexPro'],
    height: font.height,
    color: colors.foreground,
    fontSize: AppText.body,
  );
  final theme = ThemeData(
    brightness: brightness,
    colorScheme: ColorScheme(
      brightness: brightness,
      primary: colors.primary,
      onPrimary: colors.primaryForeground,
      secondary: colors.muted,
      onSecondary: colors.foreground,
      error: colors.destructive,
      onError: colors.destructiveForeground,
      surface: colors.background,
      onSurface: colors.foreground,
      outline: colors.border,
      surfaceTint: Colors.transparent,
    ),
    scaffoldBackgroundColor: colors.background,
    dividerColor: colors.border,
    splashFactory: InkSparkle.splashFactory,
    extensions: [colors],
  );
  TextStyle merge(TextStyle? style) => (style ?? base).merge(
    base.copyWith(fontSize: style?.fontSize, fontWeight: style?.fontWeight, letterSpacing: 0),
  );
  return theme.copyWith(
    textTheme: TextTheme(
      bodyLarge: merge(theme.textTheme.bodyLarge),
      bodyMedium: merge(theme.textTheme.bodyMedium),
      bodySmall: merge(theme.textTheme.bodySmall),
      titleLarge: merge(theme.textTheme.titleLarge),
      titleMedium: merge(theme.textTheme.titleMedium),
      titleSmall: merge(theme.textTheme.titleSmall),
      labelLarge: merge(theme.textTheme.labelLarge),
      labelMedium: merge(theme.textTheme.labelMedium),
      labelSmall: merge(theme.textTheme.labelSmall),
      headlineLarge: merge(theme.textTheme.headlineLarge),
      headlineMedium: merge(theme.textTheme.headlineMedium),
      headlineSmall: merge(theme.textTheme.headlineSmall),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: colors.card,
      showDragHandle: true,
      dragHandleColor: colors.border,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.lg)),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: colors.background,
      indicatorColor: colors.muted,
      iconTheme: WidgetStateProperty.resolveWith(
        (states) => IconThemeData(
          size: 22,
          color: states.contains(WidgetState.selected) ? colors.primary : colors.mutedForeground,
        ),
      ),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => states.contains(WidgetState.selected)
            ? base.copyWith(fontSize: 11, fontWeight: FontWeight.w600, color: colors.primary)
            : base.copyWith(fontSize: 11, color: colors.mutedForeground),
      ),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: colors.foreground,
      contentTextStyle: base.copyWith(color: colors.background),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.md)),
    ),
  );
}
