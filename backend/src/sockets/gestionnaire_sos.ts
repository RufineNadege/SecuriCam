import { Server, Socket } from 'socket.io';
import { BaseDeDonnees } from '../configurations/base_de_donnees';
import { Incident } from '../modeles/incident';
import { envoyerNotificationZone } from '../services/firebase_service';

export const configurerGestionnaireSOS = (io: Server, socket: Socket) => {
    // Lorsqu'un citoyen appuie sur le bouton SOS
    socket.on('declencher_sos', async (donnees: { latitude: number, longitude: number, utilisateur_id?: string }) => {
        console.log(`[SOS] Alerte reçue de l'utilisateur ${donnees.utilisateur_id || 'Anonyme'} aux coordonnées ${donnees.latitude}, ${donnees.longitude}`);

        try {
            // 1. Enregistrer l'alerte en base de données comme incident critique
            const depotIncident = BaseDeDonnees.getRepository(Incident);
            const nouvelIncident = new Incident();
            nouvelIncident.type = 'agression'; // Ou un type spécifique 'sos'
            nouvelIncident.description = 'Alerte SOS d\'urgence déclenchée via l\'application.';
            nouvelIncident.localisation = { type: 'Point', coordinates: [donnees.longitude, donnees.latitude] };
            nouvelIncident.est_anonyme = !donnees.utilisateur_id;
            nouvelIncident.statut = 'en_attente';
            
            // Note: si on a un utilisateur connecté, on devrait l'associer
            // nouvelIncident.signaleur = { id: donnees.utilisateur_id };

            await depotIncident.save(nouvelIncident);

            // 2. Diffuser l'alerte à tous les tableaux de bord de police connectés
            io.emit('nouvel_incident', {
                id: nouvelIncident.id,
                latitude: donnees.latitude,
                longitude: donnees.longitude,
                type: nouvelIncident.type,
                description: nouvelIncident.description,
                date: nouvelIncident.date_signalement
            });

            // 3. Confirmer la réception à l'utilisateur
            socket.emit('sos_confirme', { message: 'Votre alerte a été transmise aux forces de l\'ordre.', incident_id: nouvelIncident.id });

            // 4. Alerte communautaire via Push FCM (Rayon de 2 km = 2000 mètres)
            // On le fait de manière asynchrone sans bloquer la requête
            envoyerNotificationZone(
                donnees.latitude, 
                donnees.longitude, 
                2000, 
                '⚠️ ALERTE DANGER À PROXIMITÉ', 
                'Une alerte d\'urgence (Agression) a été déclenchée à moins de 2km de votre position. Soyez prudents.',
                { type: 'urgence', incident_id: nouvelIncident.id }
            );

        } catch (erreur) {
            console.error('[SOS] Erreur lors du traitement de l\'alerte:', erreur);
            socket.emit('erreur_sos', { message: 'Une erreur est survenue lors du traitement de l\'alerte.' });
        }
    });

    // Optionnel : Mettre à jour la position en temps réel de l'utilisateur en détresse
    socket.on('mise_a_jour_position_sos', (donnees: { incident_id: string, latitude: number, longitude: number }) => {
        // Diffuser la nouvelle position aux policiers
        io.to('commissariat_central').emit('position_sos_mise_a_jour', donnees);
    });

    // ------------------------------------------------------------------------
    // GESTION DES SIGNALEMENTS VISUELS (IA YOLOv8)
    // ------------------------------------------------------------------------
    socket.on('signalement_visuel', async (donnees: { gravite: string, nombre_objets: number, details_objets: any[], timestamp: string, latitude?: number, longitude?: number }) => {
        console.log(`[IA VISION] Alerte visuelle reçue ! Gravité: ${donnees.gravite}`);
        
        try {
            // Créer un incident en BDD
            const depotIncident = BaseDeDonnees.getRepository(Incident);
            const nouvelIncident = new Incident();
            nouvelIncident.type = 'agression'; // 'agression' fait partie de l'enum défini
            
            const nomsObjets = donnees.details_objets.map(o => o.classe).join(', ');
            nouvelIncident.description = `Alerte IA (Gravité: ${donnees.gravite.toUpperCase()}). Objets détectés: ${nomsObjets}.`;
            
            // Si la position n'est pas fournie, on met une position par défaut à Yaoundé (ou on récupère celle du user)
            const lat = donnees.latitude || 3.8480;
            const lon = donnees.longitude || 11.5021;
            nouvelIncident.localisation = { type: 'Point', coordinates: [lon, lat] };
            nouvelIncident.est_anonyme = true;
            nouvelIncident.statut = 'en_attente';
            
            await depotIncident.save(nouvelIncident);

            // Diffuser au dashboard de la police (qui écoute 'nouvel_incident')
            io.emit('nouvel_incident', {
                id: nouvelIncident.id,
                latitude: lat,
                longitude: lon,
                type: '🚨 ARME DÉTECTÉE (IA)',
                description: nouvelIncident.description,
                date: nouvelIncident.date_signalement || new Date()
            });
            
            console.log('[IA VISION] Alerte transmise au commissariat avec succès.');
        } catch (erreur) {
            console.error('[IA VISION] Erreur de traitement:', erreur);
        }
    });
};
