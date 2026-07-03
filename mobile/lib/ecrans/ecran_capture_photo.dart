import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../services/api_service.dart';

/// Écran de signalement visuel : le citoyen ouvre directement sa caméra,
/// prend une photo, et l'IA YOLOv8 analyse les menaces potentielles.
/// Les agents sont notifiés automatiquement via Socket.io.
class EcranCapturePhoto extends StatefulWidget {
  @override
  _EcranCapturePhotoState createState() => _EcranCapturePhotoState();
}

class _EcranCapturePhotoState extends State<EcranCapturePhoto> {
  final ImagePicker _selecteurImage = ImagePicker();

  Uint8List? _donneesImage;
  String? _nomFichierImage;
  bool _analyseEnCours = false;
  Map<String, dynamic>? _resultatAnalyse;
  String? _erreur;

  @override
  void initState() {
    super.initState();
    // Ouvrir la caméra immédiatement à l'ouverture de l'écran
    WidgetsBinding.instance.addPostFrameCallback((_) => _ouvrirCamera());
  }

  Future<void> _ouvrirCamera() async {
    try {
      final XFile? fichier = await _selecteurImage.pickImage(
        source: ImageSource.camera, // Ouvre directement la caméra native
        imageQuality: 85,
        maxWidth: 1280,
        preferredCameraDevice: CameraDevice.rear, // Caméra arrière par défaut
      );
      if (fichier == null) {
        // L'utilisateur a annulé
        if (mounted) Navigator.of(context).pop();
        return;
      }

      final Uint8List octets = await fichier.readAsBytes();
      setState(() {
        _donneesImage = octets;
        _nomFichierImage = fichier.name;
        _resultatAnalyse = null;
        _erreur = null;
      });

      // Lancer l'analyse automatiquement dès la capture
      await _envoyerPourAnalyse();
    } catch (e) {
      setState(() => _erreur = "Erreur d'accès à la caméra : $e");
    }
  }

  Future<void> _envoyerPourAnalyse() async {
    if (_donneesImage == null || _nomFichierImage == null) return;

    setState(() {
      _analyseEnCours = true;
      _resultatAnalyse = null;
      _erreur = null;
    });

    try {
      final resultat = await serviceAPI.envoyerImagePourAnalyse(
        _donneesImage!,
        _nomFichierImage!,
      );

      setState(() {
        _resultatAnalyse = resultat;
        _analyseEnCours = false;
      });

      // Si une menace est détectée, notifier les agents via Socket.io
      if (resultat['menace_detectee'] == true) {
        serviceAPI.socket.emit('signalement_visuel', {
          'gravite': resultat['gravite'],
          'nombre_objets': resultat['nombre_objets'],
          'details_objets': resultat['details_objets'],
          'timestamp': DateTime.now().toIso8601String(),
        });
      }
    } catch (e) {
      setState(() {
        _erreur = "Erreur lors de l'analyse : $e";
        _analyseEnCours = false;
      });
    }
  }

  Color _couleurGravite(String gravite) {
    if (gravite == 'elevee') return Colors.red;
    if (gravite == 'moderee') return Colors.orange;
    return Colors.green;
  }

  Widget _construireResultat() {
    if (_resultatAnalyse == null) return const SizedBox();

    final bool menace = _resultatAnalyse!['menace_detectee'] == true;
    final String gravite = (_resultatAnalyse!['gravite'] ?? 'faible').toString();
    final int nbObjets = _resultatAnalyse!['nombre_objets'] ?? 0;
    final List objets = _resultatAnalyse!['details_objets'] ?? [];
    final Color couleur = _couleurGravite(gravite);

    String messageGravite = 'Aucune menace détectée';
    IconData icone = Icons.check_circle_rounded;
    if (gravite == 'elevee') {
      messageGravite = '⚠️ MENACE ÉLEVÉE — Agents Alertés';
      icone = Icons.warning_rounded;
    } else if (gravite == 'moderee') {
      messageGravite = 'Situation à surveiller — Agents informés';
      icone = Icons.info_rounded;
    }

    return Container(
      margin: const EdgeInsets.only(top: 20),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: couleur.withOpacity(0.08),
        border: Border.all(color: couleur, width: 2),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icone, color: couleur, size: 26),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  messageGravite,
                  style: TextStyle(color: couleur, fontWeight: FontWeight.bold, fontSize: 15),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text('$nbObjets objet(s) analysé(s)', style: const TextStyle(color: Colors.white54)),
          if (objets.isNotEmpty) ...[
            const Divider(color: Colors.white12, height: 20),
            ...objets.take(8).map((obj) => Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('• ${obj['classe'] ?? '?'}', style: const TextStyle(color: Colors.white70)),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(
                      color: couleur.withOpacity(0.2),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text('${obj['confiance'] ?? 0}%',
                        style: TextStyle(color: couleur, fontSize: 12, fontWeight: FontWeight.bold)),
                  ),
                ],
              ),
            )),
          ],
          if (menace)
            Container(
              margin: const EdgeInsets.only(top: 12),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: Colors.red.withOpacity(0.12),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Row(
                children: [
                  Icon(Icons.send_rounded, color: Colors.red, size: 18),
                  SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Signalement transmis aux agents de police en temps réel',
                      style: TextStyle(color: Colors.red, fontSize: 12, fontWeight: FontWeight.bold),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF1A1A1A),
      appBar: AppBar(
        title: const Text('📷 Analyse Visuelle', style: TextStyle(fontWeight: FontWeight.bold)),
        backgroundColor: Colors.redAccent,
        centerTitle: true,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Aperçu photo
            Container(
              height: 280,
              decoration: BoxDecoration(
                color: const Color(0xFF2D2D2D),
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: _donneesImage != null ? Colors.redAccent : Colors.white12,
                  width: 2,
                ),
              ),
              child: _analyseEnCours
                  ? const Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        CircularProgressIndicator(color: Colors.redAccent, strokeWidth: 3),
                        SizedBox(height: 16),
                        Text('🔍 Analyse YOLOv8 en cours...', style: TextStyle(color: Colors.white54)),
                      ],
                    )
                  : _donneesImage != null
                      ? ClipRRect(
                          borderRadius: BorderRadius.circular(18),
                          child: Image.memory(_donneesImage!, fit: BoxFit.cover),
                        )
                      : const Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.camera_enhance_rounded, color: Colors.white24, size: 72),
                            SizedBox(height: 12),
                            Text('En attente de la caméra...', style: TextStyle(color: Colors.white38, fontSize: 14)),
                          ],
                        ),
            ),

            const SizedBox(height: 16),

            // Bouton reprendre une photo
            Row(
              children: [
                Expanded(
                  child: ElevatedButton.icon(
                    onPressed: _analyseEnCours ? null : _ouvrirCamera,
                    icon: const Icon(Icons.camera_alt_rounded),
                    label: const Text('Nouvelle photo', style: TextStyle(fontWeight: FontWeight.bold)),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF333333),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
                if (_donneesImage != null && _resultatAnalyse == null && !_analyseEnCours) ...[
                  const SizedBox(width: 12),
                  Expanded(
                    child: ElevatedButton.icon(
                      onPressed: _envoyerPourAnalyse,
                      icon: const Icon(Icons.search_rounded),
                      label: const Text('Analyser', style: TextStyle(fontWeight: FontWeight.bold)),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.redAccent,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ),
                ],
              ],
            ),

            // Erreur éventuelle
            if (_erreur != null)
              Padding(
                padding: const EdgeInsets.only(top: 16),
                child: Text(_erreur!, textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.orange)),
              ),

            // Résultats YOLOv8
            _construireResultat(),
          ],
        ),
      ),
    );
  }
}
