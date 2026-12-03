import 'package:flutter/material.dart';

/// Marka renkleri web'deki `frontend/src/index.css` ile aynı.
class AppTheme {
  const AppTheme._();

  static const accent = Color(0xFFE21D2C);

  static ThemeData get light =>
      _build(Brightness.light, const Color(0xFFF7F7F7));
  static ThemeData get dark => _build(Brightness.dark, const Color(0xFF101011));

  static ThemeData _build(Brightness brightness, Color background) => ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(
      seedColor: accent,
      brightness: brightness,
    ).copyWith(primary: accent),
    scaffoldBackgroundColor: background,
  );
}
