import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

/// The website's palette: a boutique after hours. Bottle-green dark; the photographs are the light.
abstract final class C {
  static const night = Color(0xFF10211F), deep = Color(0xFF0B1817), glass = Color(0xFF18302C), edge = Color(0xFF2F4A45);
  static const line = Color(0xFF74908A), text = Color(0xFFF0ECE4), soft = Color(0xFFA9BAB4), blush = Color(0xFFE8B9A4);
  static const stone = Color(0xFFE7E2D9), ink = Color(0xFF10211F), bad = Color(0xFFFF9D90);
}

/// Labels set like a perfume label: Bodoni for names and headings, Instrument Sans for everything you read.
TextStyle display(double size, {Color color = C.text, FontStyle? style, double height = 1.05}) =>
    GoogleFonts.bodoniModa(fontSize: size, color: color, fontStyle: style, height: height, letterSpacing: -0.4);

ThemeData flaconTheme() {
  final body = GoogleFonts.instrumentSansTextTheme(ThemeData.dark().textTheme).apply(bodyColor: C.text, displayColor: C.text);
  final scheme = const ColorScheme.dark(
    surface: C.night, onSurface: C.text, primary: C.blush, onPrimary: C.ink, secondary: C.blush, onSecondary: C.ink,
    surfaceContainerLowest: C.deep, surfaceContainerLow: C.deep, surfaceContainer: C.glass, surfaceContainerHigh: C.glass, surfaceContainerHighest: C.edge,
    outline: C.line, outlineVariant: C.edge, error: C.bad, onSurfaceVariant: C.soft,
  );
  final sans = GoogleFonts.instrumentSans().fontFamily; // buttons, chips and snack bars otherwise fall back to Roboto
  const square = RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(2)));
  return ThemeData(
    colorScheme: scheme,
    scaffoldBackgroundColor: C.night,
    textTheme: body.copyWith(
      bodyLarge: body.bodyLarge?.copyWith(fontSize: 16, height: 1.45),
      bodyMedium: body.bodyMedium?.copyWith(fontSize: 15, height: 1.45),
      labelLarge: body.labelLarge?.copyWith(fontSize: 15, fontWeight: FontWeight.w600, letterSpacing: 0.1),
    ),
    appBarTheme: AppBarTheme(backgroundColor: C.night, surfaceTintColor: Colors.transparent, elevation: 0, scrolledUnderElevation: 0, titleTextStyle: display(26), centerTitle: false),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: C.deep,
      indicatorColor: C.glass,
      height: 68,
      labelTextStyle: WidgetStateProperty.resolveWith((s) => TextStyle(fontFamily: sans, fontSize: 12, fontWeight: s.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w400, color: s.contains(WidgetState.selected) ? C.text : C.soft)),
      iconTheme: WidgetStateProperty.resolveWith((s) => IconThemeData(color: s.contains(WidgetState.selected) ? C.blush : C.soft, size: 24)),
    ),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(backgroundColor: C.blush, foregroundColor: C.ink, minimumSize: const Size(64, 52), shape: square, textStyle: TextStyle(fontFamily: sans, fontSize: 16, fontWeight: FontWeight.w600))),
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(foregroundColor: C.text, minimumSize: const Size(64, 52), shape: square, side: const BorderSide(color: C.line), textStyle: TextStyle(fontFamily: sans, fontSize: 16, fontWeight: FontWeight.w600))),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: C.blush, minimumSize: const Size(48, 48), textStyle: TextStyle(fontFamily: sans, fontSize: 15, fontWeight: FontWeight.w600))),
    chipTheme: ChipThemeData(backgroundColor: C.night, selectedColor: C.blush, side: const BorderSide(color: C.edge), labelStyle: TextStyle(fontFamily: sans, color: C.text, fontSize: 14), secondaryLabelStyle: TextStyle(fontFamily: sans, color: C.ink, fontSize: 14), shape: const StadiumBorder(), showCheckmark: false, padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8)),
    inputDecorationTheme: const InputDecorationTheme(
      filled: true, fillColor: C.deep,
      border: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(2)), borderSide: BorderSide(color: C.edge)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(2)), borderSide: BorderSide(color: C.edge)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.all(Radius.circular(2)), borderSide: BorderSide(color: C.blush, width: 1.5)),
      hintStyle: TextStyle(color: C.soft), labelStyle: TextStyle(color: C.soft),
      contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    ),
    bottomSheetTheme: const BottomSheetThemeData(backgroundColor: C.night, surfaceTintColor: Colors.transparent, showDragHandle: true, dragHandleColor: C.edge, shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20)))),
    snackBarTheme: SnackBarThemeData(backgroundColor: C.text, contentTextStyle: TextStyle(fontFamily: sans, color: C.ink, fontSize: 15), actionTextColor: C.ink, behavior: SnackBarBehavior.floating, shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(4)))),
    dividerTheme: const DividerThemeData(color: C.edge, space: 1, thickness: 1),
    segmentedButtonTheme: SegmentedButtonThemeData(style: SegmentedButton.styleFrom(backgroundColor: C.deep, selectedBackgroundColor: C.glass, selectedForegroundColor: C.text, foregroundColor: C.soft, side: const BorderSide(color: C.edge), minimumSize: const Size(0, 44))),
    switchTheme: SwitchThemeData(thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? C.ink : C.soft), trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? C.blush : C.glass)),
    listTileTheme: const ListTileThemeData(iconColor: C.soft, contentPadding: EdgeInsets.symmetric(horizontal: 20, vertical: 2)),
    splashFactory: InkSparkle.splashFactory,
  );
}
