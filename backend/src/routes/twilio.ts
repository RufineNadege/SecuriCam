import { Router, Request, Response } from 'express';
import { BaseDeDonnees } from '../configurations/base_de_donnees';
import { Incident } from '../modeles/incident';

const routeur = Router();

// Webhook pour recevoir les requêtes USSD / SMS de Twilio
routeur.post('/webhook', async (req: Request, res: Response) => {
    // Twilio envoie les données du SMS ou USSD dans le corps de la requête (x-www-form-urlencoded)
    const { Body, From } = req.body;
    
    console.log(`[Twilio] Message reçu de ${From} : ${Body}`);

    try {
        // Logique simplifiée pour parser le message USSD ou SMS
        // Exemple de format SMS : "SOS 11.523 3.864 Agression"
        const parties = Body.trim().split(' ');
        
        let xmlReponse = '';

        if (parties[0].toUpperCase() === 'SOS') {
            const depotIncident = BaseDeDonnees.getRepository(Incident);
            const nouvelIncident = new Incident();
            
            nouvelIncident.type = 'autre'; // On pourrait le déduire du message
            nouvelIncident.description = `Alerte via SMS/USSD : ${Body}`;
            
            // Si on a les coordonnées dans le message
            if (parties.length >= 3) {
                const lat = parseFloat(parties[1]);
                const lon = parseFloat(parties[2]);
                if (!isNaN(lat) && !isNaN(lon)) {
                    nouvelIncident.localisation = { type: 'Point', coordinates: [lon, lat] };
                }
            } else {
                // Point par défaut ou traitement d'erreur si la loc manque
                nouvelIncident.localisation = { type: 'Point', coordinates: [11.5, 3.8] }; // Yaoundé par défaut
            }

            nouvelIncident.statut = 'en_attente';
            await depotIncident.save(nouvelIncident);
            
            // Format de réponse TwiML
            xmlReponse = `<?xml version="1.0" encoding="UTF-8"?>
            <Response>
                <Message>SecuriCam: Votre alerte a bien été reçue et transmise aux autorités.</Message>
            </Response>`;
        } else {
            xmlReponse = `<?xml version="1.0" encoding="UTF-8"?>
            <Response>
                <Message>SecuriCam: Format incorrect. Envoyez "SOS [Latitude] [Longitude] [Description]"</Message>
            </Response>`;
        }

        res.type('text/xml');
        res.send(xmlReponse);
        
    } catch (erreur) {
        console.error('[Twilio] Erreur lors du traitement:', erreur);
        res.type('text/xml');
        res.send(`<?xml version="1.0" encoding="UTF-8"?><Response><Message>Erreur système</Message></Response>`);
    }
});

export default routeur;
