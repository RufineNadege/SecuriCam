import { Server, Socket } from 'socket.io';
import { configurerGestionnaireSOS } from './gestionnaire_sos';
import { configurerGestionnaireChat } from './gestionnaire_chat';

export const initialiserSockets = (io: Server) => {
    io.on('connection', (socket: Socket) => {
        console.log(`Nouvelle connexion Socket.io : ${socket.id}`);

        // Permettre aux commissariats de s'abonner aux alertes
        socket.on('rejoindre_salle_police', () => {
            socket.join('commissariat_central');
            console.log(`Socket ${socket.id} a rejoint la salle de police.`);
        });

        // Configurer les autres gestionnaires d'événements
        configurerGestionnaireSOS(io, socket);
        configurerGestionnaireChat(io, socket);

        socket.on('disconnect', () => {
            console.log(`Déconnexion Socket.io : ${socket.id}`);
        });
    });
};
