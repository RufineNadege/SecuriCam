import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { ioGlobal } from '../serveur';

// Initialisation de Firebase Admin
// Assurez-vous d'avoir téléchargé la clé de compte de service Firebase
// et de définir son chemin dans la variable d'environnement GOOGLE_APPLICATION_CREDENTIALS

export const initialiserFirebase = () => {
    try {
        if (!getApps().length) {
            initializeApp({
                credential: applicationDefault(),
                // databaseURL: "https://votre_projet.firebaseio.com"
            });
            console.log('Firebase Admin initialisé avec succès.');
        }
    } catch (erreur) {
        console.error('Erreur lors de l\'initialisation de Firebase Admin. Vérifiez vos variables d\'environnement:', erreur);
    }
};

export const envoyerNotificationPush = async (token: string, titre: string, corps: string, donnees: any = {}) => {
    try {
        const message = {
            notification: {
                title: titre,
                body: corps
            },
            data: donnees,
            token: token
        };
        
        const reponse = await getMessaging().send(message);
        console.log('Notification push envoyée avec succès:', reponse);
        return reponse;
    } catch (erreur) {
        console.error('Erreur lors de l\'envoi de la notification push:', erreur);
        throw erreur;
    }
};

import { BaseDeDonnees } from '../configurations/base_de_donnees';
import { TokenFCM } from '../modeles/token_fcm';

/**
 * Envoie une notification push à tous les appareils situés dans un rayon donné.
 */
export const envoyerNotificationZone = async (lat: number, lon: number, rayonMetres: number, titre: string, corps: string, donnees: any = {}) => {
    try {
        const depotToken = BaseDeDonnees.getRepository(TokenFCM);
        
        // Requête PostGIS pour trouver les tokens dans le rayon (ST_DWithin utilise le SRID 4326, donc distance en degrés ou utiliser le cast geography)
        // L'utilisation du cast ::geography permet à ST_DWithin de calculer la distance en mètres.
        const tokensProches = await depotToken
            .createQueryBuilder('token_fcm')
            .where('ST_DWithin(token_fcm.localisation::geography, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography, :rayonMetres)', { lon, lat, rayonMetres })
            .getMany();

        if (tokensProches.length === 0) {
            console.log(`Aucun appareil trouvé dans un rayon de ${rayonMetres}m.`);
            return;
        }

        const tokensStrings = tokensProches.map(t => t.token);

        const messageMulticast = {
            notification: {
                title: titre,
                body: corps
            },
            data: donnees,
            tokens: tokensStrings
        };

        let reponse: any = null;
        try {
            reponse = await getMessaging().sendEachForMulticast(messageMulticast);
            console.log(`Notification de zone envoyée : ${reponse.successCount} succès, ${reponse.failureCount} échecs.`);
        } catch (fcmErr) {
            console.warn(`[Avertissement] Échec de l'envoi FCM (Ignoré en dev) : ${fcmErr}`);
        }
        
        // Émettre également via WebSocket pour les clients connectés en temps réel (MVP)
        if (ioGlobal) {
            ioGlobal.emit('alerte_zonale', {
                titre,
                corps,
                donnees,
                lat,
                lon,
                rayonMetres,
                timestamp: new Date().toISOString()
            });
            console.log('Événement alerte_zonale émis via WebSocket.');
        }
        
        return reponse;
    } catch (erreur) {
        console.error('Erreur lors de l\'envoi de la notification zonale:', erreur);
    }
};
