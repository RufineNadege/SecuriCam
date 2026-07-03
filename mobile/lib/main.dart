import 'package:flutter/material.dart';
import 'ecrans/ecran_sos.dart';

void main() {
  runApp(const SecuriCamApp());
}

class SecuriCamApp extends StatelessWidget {
  const SecuriCamApp({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SecuriCam',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        primarySwatch: Colors.red,
        fontFamily: 'Roboto',
      ),
      home: EcranSOS(), // L'application démarre directement sur l'écran SOS pour l'instant
    );
  }
}
