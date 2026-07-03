import 'package:flutter/material.dart';
import 'dart:convert';
import '../services/api_service.dart';

class EcranChat extends StatefulWidget {
  final String policeId;

  EcranChat({this.policeId = 'police'});

  @override
  _EcranChatState createState() => _EcranChatState();
}

class _EcranChatState extends State<EcranChat> {
  final TextEditingController _controller = TextEditingController();
  final List<Map<String, dynamic>> _messages = [];
  final String _monId = 'citoyen_123'; // Simulé pour le MVP

  @override
  void initState() {
    super.initState();
    _configurerSockets();
    _rejoindreChat();
  }

  void _configurerSockets() {
    // Écouter les messages chiffrés entrants
    serviceAPI.socket.on('nouveau_message_e2e', (data) {
      // 1. Déchiffrement local (Mock)
      String texteClair = _dechiffrerE2E(data['contenu_chiffre']);
      
      setState(() {
        _messages.add({
          'texte': texteClair,
          'estMoi': false,
          'timestamp': DateTime.parse(data['timestamp']),
        });
      });

      // 2. Marquer comme lu
      serviceAPI.socket.emit('marquer_lu_e2e', {
        'message_id': data['id'],
        'expediteur_id': data['expediteur_id']
      });
    });
  }

  void _rejoindreChat() {
    serviceAPI.socket.emit('rejoindre_chat', _monId);
  }

  // --- MOCK SIGNAL PROTOCOL ---
  String _chiffrerE2E(String clair) {
    String base64Clair = base64Encode(utf8.encode(clair));
    return 'E2E_MSG::$base64Clair::SIG_${DateTime.now().millisecondsSinceEpoch}';
  }

  String _dechiffrerE2E(String chiffre) {
    if (!chiffre.startsWith('E2E_MSG::')) return chiffre;
    try {
      List<String> parts = chiffre.split('::');
      return utf8.decode(base64Decode(parts[1]));
    } catch (e) {
      return '🔒 Erreur de déchiffrement';
    }
  }
  // ----------------------------

  void _envoyerMessage() {
    String texte = _controller.text.trim();
    if (texte.isEmpty) return;

    // 1. Chiffrement
    String paquetChiffre = _chiffrerE2E(texte);

    // 2. Envoi au relai
    serviceAPI.socket.emit('envoyer_message_e2e', {
      'expediteur_id': _monId,
      'destinataire_id': widget.policeId,
      'contenu_chiffre': paquetChiffre,
    });

    // 3. Affichage local
    setState(() {
      _messages.add({
        'texte': texte,
        'estMoi': true,
        'timestamp': DateTime.now(),
      });
    });

    _controller.clear();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF0F2F5), // Fond clair type WhatsApp
      appBar: AppBar(
        title: Row(
          children: [
            Icon(Icons.lock, color: Colors.greenAccent, size: 18),
            SizedBox(width: 8),
            Text('SecuriCam E2E', style: TextStyle(fontWeight: FontWeight.bold)),
          ],
        ),
        backgroundColor: const Color(0xFF075E54), // Vert foncé
        elevation: 1,
      ),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: EdgeInsets.symmetric(vertical: 6),
            color: const Color(0xFFE1F5FE),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.security, size: 14, color: Colors.blue[800]),
                SizedBox(width: 6),
                Text(
                  'Les messages sont chiffrés de bout en bout',
                  style: TextStyle(color: Colors.blue[800], fontSize: 12, fontWeight: FontWeight.w500),
                ),
              ],
            ),
          ),
          Expanded(
            child: ListView.builder(
              padding: EdgeInsets.symmetric(horizontal: 10, vertical: 20),
              itemCount: _messages.length,
              itemBuilder: (context, index) {
                final msg = _messages[index];
                return _buildMessageBulle(msg['texte'], msg['estMoi'], msg['timestamp']);
              },
            ),
          ),
          _buildZoneSaisie(),
        ],
      ),
    );
  }

  Widget _buildMessageBulle(String texte, bool estMoi, DateTime time) {
    return Align(
      alignment: estMoi ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.75),
        margin: EdgeInsets.only(bottom: 12),
        padding: EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: estMoi ? const Color(0xFFDCF8C6) : Colors.white, // Vert clair WhatsApp pour "Moi", blanc pour l'autre
          borderRadius: BorderRadius.circular(12).copyWith(
            bottomRight: estMoi ? Radius.zero : Radius.circular(12),
            bottomLeft: !estMoi ? Radius.zero : Radius.circular(12),
          ),
          boxShadow: [
            BoxShadow(color: Colors.black12, blurRadius: 2, offset: Offset(0, 1))
          ]
        ),
        child: Wrap(
          alignment: WrapAlignment.end,
          crossAxisAlignment: WrapCrossAlignment.end,
          children: [
            Padding(
              padding: const EdgeInsets.only(right: 8.0),
              child: Text(
                texte,
                style: TextStyle(color: Colors.black87, fontSize: 15),
              ),
            ),
            Text(
              "${time.hour.toString().padLeft(2, '0')}:${time.minute.toString().padLeft(2, '0')}",
              style: TextStyle(color: Colors.black45, fontSize: 11),
            )
          ],
        ),
      ),
    );
  }

  Widget _buildZoneSaisie() {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 8, vertical: 10),
      color: Colors.white,
      child: SafeArea(
        child: Row(
          children: [
            Expanded(
              child: TextField(
                controller: _controller,
                style: const TextStyle(color: Colors.black), // TEXTE EN NOIR
                decoration: InputDecoration(
                  hintText: 'Message...',
                  hintStyle: const TextStyle(color: Colors.black54),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(25),
                    borderSide: BorderSide.none,
                  ),
                  filled: true,
                  fillColor: const Color(0xFFF0F0F0),
                  contentPadding: EdgeInsets.symmetric(horizontal: 20, vertical: 10),
                ),
                onSubmitted: (_) => _envoyerMessage(),
              ),
            ),
            SizedBox(width: 8),
            CircleAvatar(
              backgroundColor: const Color(0xFF075E54),
              radius: 24,
              child: IconButton(
                icon: Icon(Icons.send, color: Colors.white),
                onPressed: _envoyerMessage,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
