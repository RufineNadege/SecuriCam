import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:flutter/foundation.dart' show kIsWeb;

class ServiceAPI {
  // L'adresse IP locale de votre ordinateur sur le réseau Wi-Fi
  // Permet au vrai téléphone de s'y connecter
  static final String baseUrl = 'http://172.20.10.3:3000/api';
  static final String socketUrl = 'http://172.20.10.3:3000';
  
  late io.Socket socket;
  bool _socketInitialise = false;

  // Initialisation du Socket
  void initialiserSocket() {
    if (_socketInitialise) return;

    socket = io.io(socketUrl, <String, dynamic>{
      'transports': ['websocket'],
      'autoConnect': false,
    });

    socket.connect();

    socket.onConnect((_) {
      print('Connecté au serveur Socket.io avec l\'ID: ${socket.id}');
    });

    socket.on('sos_confirme', (data) {
      print('Confirmation reçue du serveur: $data');
      // On pourra déclencher une notification locale ici
    });

    socket.onDisconnect((_) => print('Déconnecté du serveur'));
    
    _socketInitialise = true;
  }

  // Déclencher une alerte SOS en temps réel
  void envoyerSOS(double latitude, double longitude, {String? utilisateurId}) {
    socket.emit('declencher_sos', {
      'latitude': latitude,
      'longitude': longitude,
      'utilisateur_id': utilisateurId,
    });
    print('Alerte SOS envoyée aux coordonnées $latitude, $longitude');
  }

  // Exemple d'appel API REST pour créer un incident détaillé (NLP)
  Future<Map<String, dynamic>?> signalerIncident(String description, double lat, double lon) async {
    try {
      final response = await http.post(
        Uri.parse('$baseUrl/incidents'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'type': 'autre',
          'description': description,
          'latitude': lat,
          'longitude': lon,
          'est_anonyme': true
        }),
      );

      if (response.statusCode == 201) {
        return jsonDecode(response.body);
      }
    } catch (e) {
      print('Erreur lors du signalement: $e');
    }
    return null;
  }

  // Enregistrement du token Firebase Cloud Messaging (FCM)
  Future<void> enregistrerTokenFCM(String token, double lat, double lon) async {
    try {
      await http.post(
        Uri.parse('$baseUrl/tokens-fcm'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'token': token,
          'lat': lat,
          'lon': lon,
        }),
      );
      print('Token FCM enregistré avec la position $lat, $lon');
    } catch (e) {
      print('Erreur lors de l\'enregistrement du token FCM: $e');
    }
  }

  /// Envoie une image vers le backend pour analyse YOLOv8.
  /// Retourne le résultat JSON avec les objets détectés et le niveau de gravité.
  Future<Map<String, dynamic>> envoyerImagePourAnalyse(
    Uint8List octetsImage,
    String nomFichier,
  ) async {
    try {
      final requete = http.MultipartRequest(
        'POST',
        Uri.parse('$baseUrl/ia/vision/analyser'),
      );

      // Détecter le type MIME selon l'extension du fichier
      final extension = nomFichier.split('.').last.toLowerCase();
      final typeMime = extension == 'png' ? 'image/png' : 'image/jpeg';

      requete.files.add(http.MultipartFile.fromBytes(
        'image', // Nom du champ attendu par le backend (multer.single('image'))
        octetsImage,
        filename: nomFichier,
        contentType: MediaType.parse(typeMime),
      ));

      final reponseStream = await requete.send().timeout(const Duration(seconds: 30));
      final reponse = await http.Response.fromStream(reponseStream);

      if (reponse.statusCode == 200) {
        return jsonDecode(reponse.body) as Map<String, dynamic>;
      } else {
        return {'erreur': 'Erreur serveur (${reponse.statusCode})', 'menace_detectee': false};
      }
    } catch (e) {
      print('Erreur lors de l\'analyse d\'image: $e');
      return {'erreur': e.toString(), 'menace_detectee': false};
    }
  }
}

// Instance globale (singleton) pour faciliter l'accès dans toute l'app
final serviceAPI = ServiceAPI();
