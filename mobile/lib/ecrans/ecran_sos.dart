import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import '../services/api_service.dart';
import 'ecran_chat.dart'; // Import de l'écran de chat
import 'ecran_capture_photo.dart';

class EcranSOS extends StatefulWidget {
  @override
  _EcranSOSState createState() => _EcranSOSState();
}

class _EcranSOSState extends State<EcranSOS> with SingleTickerProviderStateMixin {
  late AnimationController _animationController;
  late Animation<double> _animation;
  bool _chargement = false;
  String _statut = "Appuyez 3 secondes pour alerter la police";

  @override
  void initState() {
    super.initState();
    // Animation de pulsation pour le bouton SOS
    _animationController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 2),
    )..repeat(reverse: true);
    
    _animation = Tween<double>(begin: 1.0, end: 1.15).animate(
      CurvedAnimation(parent: _animationController, curve: Curves.easeInOut),
    );

    // Initialiser la connexion Socket
    serviceAPI.initialiserSocket();
    
    // Écouter les alertes zonales du serveur
    serviceAPI.socket.on('alerte_zonale', (data) {
      _afficherAlerteZonale(data);
    });
    
    // Enregistrer le smartphone en arrière-plan
    _enregistrerAppareil();
  }

  Future<void> _enregistrerAppareil() async {
    try {
      // 1. Obtenir la position pour le ciblage zonal
      bool serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) return;
      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
        if (permission == LocationPermission.denied) return;
      }
      Position position = await Geolocator.getCurrentPosition(
          desiredAccuracy: LocationAccuracy.high);

      // 2. Générer/Récupérer le token FCM
      // Pour l'instant on utilise un token de test en attendant la connexion de votre vrai projet Firebase
      String tokenUnique = "FCM_TOKEN_SIMULE_\${DateTime.now().millisecondsSinceEpoch}";

      // 3. Envoyer le token et la position à notre backend
      await serviceAPI.enregistrerTokenFCM(tokenUnique, position.latitude, position.longitude);
      print("✅ Smartphone enregistré avec succès pour les alertes Push (Token: $tokenUnique)");
    } catch (e) {
      print("Erreur d'enregistrement FCM: $e");
    }
  }

  // Popup d'urgence bloquante lors d'une alerte dans la zone
  void _afficherAlerteZonale(dynamic data) {
    if (!mounted) return;
    showDialog(
      context: context,
      barrierDismissible: false, // Ne peut pas être fermé en cliquant à côté
      builder: (BuildContext ctx) {
        return WillPopScope(
          onWillPop: () async => false, // Bouton retour désactivé
          child: AlertDialog(
            backgroundColor: const Color(0xFFB71C1C),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Row(
              children: const [
                Icon(Icons.warning_amber_rounded, color: Colors.white, size: 32),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    '⚠️ DANGER DANS VOTRE ZONE',
                    style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold),
                  ),
                ),
              ],
            ),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  data['corps'] ?? 'Une alerte de sécurité a été déclenchée dans votre zone.',
                  style: const TextStyle(color: Colors.white70, fontSize: 15),
                ),
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: Colors.black26,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    '🛡️ ${data['titre'] ?? 'Alerte SecuriCam'}',
                    style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                  ),
                ),
              ],
            ),
            actions: [
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  onPressed: () => Navigator.of(ctx).pop(),
                  icon: const Icon(Icons.check_circle_outline),
                  label: const Text('J\'AI COMPRIS — RESTER EN SÉCURITÉ'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: const Color(0xFFB71C1C),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    textStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  @override
  void dispose() {
    _animationController.dispose();
    serviceAPI.socket.dispose();
    super.dispose();
  }

  Future<void> _declencherSOS() async {
    setState(() {
      _chargement = true;
      _statut = "Localisation en cours...";
    });

    try {
      // 1. Demander la permission et obtenir la position GPS
      bool serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        throw Exception("Les services de localisation sont désactivés.");
      }

      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
        if (permission == LocationPermission.denied) {
          throw Exception("Les permissions de localisation sont refusées.");
        }
      }

      Position position = await Geolocator.getCurrentPosition(
          desiredAccuracy: LocationAccuracy.high);

      setState(() {
        _statut = "Envoi de l'alerte aux autorités...";
      });

      // 2. Envoyer l'alerte via WebSocket
      serviceAPI.envoyerSOS(position.latitude, position.longitude);

      setState(() {
        _statut = "ALERTE ENVOYÉE ! Restez en sécurité.";
        _chargement = false;
      });

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text("Alerte transmise avec succès aux forces de l'ordre."),
          backgroundColor: Colors.green,
        ),
      );

    } catch (e) {
      setState(() {
        _chargement = false;
        _statut = "Erreur: ${e.toString().replaceAll('Exception: ', '')}";
      });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text("Échec de l'envoi de l'alerte."),
          backgroundColor: Colors.red,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF1E1E1E),
      appBar: AppBar(
        title: const Text('SecuriCam - Urgence', style: TextStyle(fontWeight: FontWeight.bold)),
        backgroundColor: Colors.redAccent,
        centerTitle: true,
        actions: [
          IconButton(
            icon: Icon(Icons.chat_bubble_outline),
            tooltip: 'Chat Sécurisé avec la Police',
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (context) => EcranChat()),
              );
            },
          ),
        ],
      ),
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            ScaleTransition(
              scale: _animation,
              child: GestureDetector(
                onLongPress: _chargement ? null : _declencherSOS,
                child: Container(
                  width: 250,
                  height: 250,
                  decoration: BoxDecoration(
                    color: Colors.red,
                    shape: BoxShape.circle,
                    boxShadow: [
                      BoxShadow(
                        color: Colors.redAccent.withOpacity(0.6),
                        blurRadius: 30,
                        spreadRadius: 10,
                      )
                    ],
                  ),
                  child: Center(
                    child: _chargement 
                      ? const CircularProgressIndicator(color: Colors.white)
                      : const Text(
                          "SOS",
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 70,
                            fontWeight: FontWeight.w900,
                            letterSpacing: 2
                          ),
                        ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 40),
            Text(
              _statut,
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: Colors.white70,
                fontSize: 18,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 40),
            ElevatedButton.icon(
              icon: const Icon(Icons.chat_bubble_outline, color: Colors.white),
              label: const Text(
                'Ouvrir le Chat Sécurisé',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: Colors.blueAccent,
                padding: const EdgeInsets.symmetric(horizontal: 30, vertical: 15),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(30),
                ),
              ),
              onPressed: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (context) => EcranChat()),
                );
              },
            ),
            const SizedBox(height: 20),
            ElevatedButton.icon(
              icon: const Icon(Icons.camera_alt_rounded, color: Colors.white),
              label: const Text(
                'Signaler avec une Photo',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: Colors.orangeAccent,
                padding: const EdgeInsets.symmetric(horizontal: 30, vertical: 15),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(30),
                ),
              ),
              onPressed: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (context) => EcranCapturePhoto()),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
