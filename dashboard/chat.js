// =============================================
// SECURICAM - CHAT SÉCURISÉ E2E (DASHBOARD POLICE)
// =============================================

const URL_SERVEUR = 'http://localhost:3000';
let socket;
let conversationActiveId = null;
let dernierJourAffiche = null; // Pour gérer les séparateurs de date

// =============================================
// MOCK : SIGNAL PROTOCOL (CHIFFREMENT E2E)
// =============================================
// Dans un environnement de production, on utiliserait le vrai protocole Signal.
// Le texte "en clair" n'est JAMAIS envoyé au serveur.
const SignalProtocolMock = {
    chiffrer: (texteClair, destinataireId) => {
        // Encodage Base64 UTF-8 correct (compatible avec utf8.encode de Dart)
        const base64Utf8 = btoa(unescape(encodeURIComponent(texteClair)));
        return `E2E_MSG::${base64Utf8}::SIG_${Math.random().toString(36).substr(2, 9)}`;
    },
    dechiffrer: (texteChiffre) => {
        if (!texteChiffre.startsWith('E2E_MSG::')) return texteChiffre;
        try {
            const parts = texteChiffre.split('::');
            // Décodage Base64 UTF-8 correct (compatible avec utf8.decode de Dart)
            return decodeURIComponent(escape(atob(parts[1])));
        } catch (e) {
            return "🔒 [Erreur de déchiffrement]";
        }
    }
};

// =============================================
// INITIALISATION
// =============================================
document.addEventListener('DOMContentLoaded', () => {
    initialiserSocket();
    chargerConversationsMock(); // Simulation de liste pour le MVP
    
    document.getElementById('input-message').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') envoyerMessageUi();
    });
});

function initialiserSocket() {
    socket = io(URL_SERVEUR);

    socket.on('connect', () => {
        console.log('Connecté au serveur de chat avec l\'ID:', socket.id);
        // La police s'enregistre dans sa room
        socket.emit('rejoindre_chat', 'police');
    });

    socket.on('nouveau_message_e2e', (data) => {
        console.log('Paquet chiffré reçu:', data.contenu_chiffre);
        
        // Déchiffrement local dans le navigateur (le serveur n'a rien vu)
        const texteEnClair = SignalProtocolMock.dechiffrer(data.contenu_chiffre);
        
        if (conversationActiveId === data.expediteur_id) {
            afficherMessage(texteEnClair, 'citoyen', new Date(data.timestamp));
            socket.emit('marquer_lu_e2e', { message_id: data.id, expediteur_id: data.expediteur_id });
        }
        
        // 1. Jouer la sonnerie en boucle
        const audio = document.getElementById('audio-message');
        if (audio) {
            audio.play().catch(e => console.warn('Son bloqué par le navigateur', e));
        }
        // 2. Afficher l'overlay via style.display (évite le conflit avec inline style)
        const overlay = document.getElementById('chat-alert-overlay');
        if (overlay) overlay.style.display = 'flex';
    });

    socket.on('message_e2e_envoye', (data) => {
        console.log('Message transmis avec succès', data);
    });
}

// Fonction pour acquitter la sonnerie de message
window.acquitterMessageAlerte = function() {
    const audio = document.getElementById('audio-message');
    if (audio) {
        audio.pause();
        audio.currentTime = 0;
    }
    const overlay = document.getElementById('chat-alert-overlay');
    if (overlay) overlay.style.display = 'none';
};

// =============================================
// UI - CONVERSATIONS
// =============================================
function chargerConversationsMock() {
    const liste = document.getElementById('liste-conversations');
    liste.innerHTML = `
        <li class="conversation-item" onclick="ouvrirConversation('citoyen_123', 'Citoyen Anonyme #123')">
            <span class="conversation-nom">Citoyen Anonyme #123</span>
            <span class="conversation-apercu">Alerte Agression RGV8+...</span>
        </li>
        <li class="conversation-item" onclick="ouvrirConversation('citoyen_890', 'Citoyen Anonyme #890')">
            <span class="conversation-nom">Citoyen Anonyme #890</span>
            <span class="conversation-apercu">Demande d'information...</span>
        </li>
    `;
}

async function ouvrirConversation(id, nom) {
    conversationActiveId = id;
    
    // UI Updates
    document.getElementById('chat-titre').textContent = nom;
    document.getElementById('badge-e2e').classList.remove('cache');
    document.getElementById('zone-saisie').classList.remove('cache');
    
    // Mettre en surbrillance dans la liste
    document.querySelectorAll('.conversation-item').forEach(el => el.classList.remove('actif'));
    event.currentTarget.classList.add('actif');

    // Charger l'historique
    const container = document.getElementById('messages-container');
    container.innerHTML = '<div style="text-align:center; color:white;">Déchiffrement de l\'historique... 🔒</div>';
    dernierJourAffiche = null; // Reset pour la nouvelle conversation

    try {
        const reponse = await fetch(`${URL_SERVEUR}/api/messages/${id}`);
        if (!reponse.ok) throw new Error('Erreur API');
        
        const messages = await reponse.json();
        container.innerHTML = ''; // Clear

        if (messages.length === 0) {
            container.innerHTML = `
                <div class="empty-state-chat">
                    <div class="lock-icon">🔒</div>
                    <p>Canal E2E sécurisé établi.</p>
                </div>`;
            return;
        }

        messages.forEach(msg => {
            const texteEnClair = SignalProtocolMock.dechiffrer(msg.contenu_chiffre);
            const type = msg.expediteur_id === 'police' ? 'police' : 'citoyen';
            afficherMessage(texteEnClair, type, new Date(msg.timestamp));
        });

    } catch (erreur) {
        console.error('Erreur chargement historique', erreur);
        container.innerHTML = '<div style="color:red;">Erreur lors du chargement.</div>';
    }
}

// =============================================
// UI - MESSAGES
// =============================================
function envoyerMessageUi() {
    if (!conversationActiveId) return;
    
    const input = document.getElementById('input-message');
    const texteEnClair = input.value.trim();
    if (!texteEnClair) return;

    // 1. Chiffrement Côté Client (Naviagteur)
    const paquetChiffre = SignalProtocolMock.chiffrer(texteEnClair, conversationActiveId);
    
    // 2. Affichage local
    afficherMessage(texteEnClair, 'police', new Date());
    input.value = '';

    // 3. Envoi du paquet chiffré au serveur relais
    socket.emit('envoyer_message_e2e', {
        expediteur_id: 'police',
        destinataire_id: conversationActiveId,
        contenu_chiffre: paquetChiffre
    });
}

function afficherMessage(texte, type, dateObj) {
    const container = document.getElementById('messages-container');
    
    // Supprimer le empty state si présent
    const emptyState = container.querySelector('.empty-state-chat');
    if (emptyState) emptyState.remove();

    // Séparateur de date type WhatsApp
    const jourStr = dateObj.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    if (jourStr !== dernierJourAffiche) {
        const divDate = document.createElement('div');
        divDate.className = 'date-separator';
        divDate.innerHTML = `<span>${jourStr}</span>`;
        container.appendChild(divDate);
        dernierJourAffiche = jourStr;
    }

    const bulle = document.createElement('div');
    bulle.className = `message-bulle message-${type}`;
    
    const heure = dateObj.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    
    bulle.innerHTML = `
        <div class="message-texte">${texte}</div>
        <div class="message-meta">
            <span>${heure}</span>
            ${type === 'police' ? '<span>🔒</span>' : ''}
        </div>
    `;
    
    container.appendChild(bulle);
    container.scrollTop = container.scrollHeight;
}
