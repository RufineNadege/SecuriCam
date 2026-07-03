import { Server, Socket } from 'socket.io';
import { BaseDeDonnees } from '../configurations/base_de_donnees';
import { MessageChat } from '../modeles/message_chat';

export const configurerGestionnaireChat = (io: Server, socket: Socket) => {
    
    // Rejoindre une "salle" (room) personnelle pour recevoir ses messages directs
    socket.on('rejoindre_chat', (utilisateurId: string) => {
        socket.join(utilisateurId);
        console.log(`[Chat] Utilisateur ${utilisateurId} a rejoint le système de chat.`);
    });

    // Envoi d'un message chiffré de bout en bout
    socket.on('envoyer_message_e2e', async (donnees: { expediteur_id: string, destinataire_id: string, contenu_chiffre: string }) => {
        console.log(`[Chat E2E] Message reçu de ${donnees.expediteur_id} pour ${donnees.destinataire_id}`);
        
        try {
            // 1. Sauvegarder le message chiffré en base de données
            const depotMessage = BaseDeDonnees.getRepository(MessageChat);
            const nouveauMessage = depotMessage.create({
                expediteur_id: donnees.expediteur_id,
                destinataire_id: donnees.destinataire_id,
                contenu_chiffre: donnees.contenu_chiffre,
                statut: 'envoye'
            });
            await depotMessage.save(nouveauMessage);

            // 2. Transmettre le message au destinataire via sa Room Socket.io
            // Le serveur sert uniquement de relai, il ne déchiffre RIEN.
            io.to(donnees.destinataire_id).emit('nouveau_message_e2e', {
                id: nouveauMessage.id,
                expediteur_id: nouveauMessage.expediteur_id,
                contenu_chiffre: nouveauMessage.contenu_chiffre,
                timestamp: nouveauMessage.timestamp
            });

            // 3. Confirmer l'envoi à l'expéditeur
            socket.emit('message_e2e_envoye', { message_id: nouveauMessage.id });

        } catch (erreur) {
            console.error('[Chat E2E] Erreur lors de l\'envoi du message:', erreur);
            socket.emit('erreur_chat', { message: 'Impossible de transmettre le message.' });
        }
    });

    // Notification de lecture
    socket.on('marquer_lu_e2e', async (donnees: { message_id: string, expediteur_id: string }) => {
        try {
            const depotMessage = BaseDeDonnees.getRepository(MessageChat);
            await depotMessage.update(donnees.message_id, { statut: 'lu' });
            
            // Informer l'expéditeur d'origine que son message a été lu
            io.to(donnees.expediteur_id).emit('message_e2e_lu', { message_id: donnees.message_id });
        } catch (erreur) {
            console.error('[Chat E2E] Erreur lors de la mise à jour du statut:', erreur);
        }
    });
};
