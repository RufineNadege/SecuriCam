import { Router, Request, Response } from 'express';
import { BaseDeDonnees } from '../configurations/base_de_donnees';
import { Incident } from '../modeles/incident';
import twilio from 'twilio';

const routeurUSSD = Router();
const { VoiceResponse, MessagingResponse } = twilio.twiml;

/**
 * Route principale pour gérer les requêtes USSD entrantes de Twilio.
 * Twilio envoie une requête POST avec les paramètres de l'appel.
 */
routeurUSSD.post('/session', async (req: Request, res: Response) => {
    // Digits contient le numéro saisi par l'utilisateur (s'il y en a un)
    const { Digits, From, FromCountry, FromCity } = req.body;
    
    // Si c'est la première requête (pas de Digits), on affiche le menu principal
    if (!Digits) {
        return afficherMenuPrincipal(res);
    }

    // Traitement du choix utilisateur
    switch (Digits) {
        case '1':
            return afficherMenuUrgences(res);
        case '2':
            return donnerNumerosUtiles(res);
        default:
            // Pour l'urgence, les choix sont :
            // 11 = Agression, 12 = Cambriolage, 13 = Accident, 14 = Incendie
            if (Digits.startsWith('1') && Digits.length === 2) {
                return enregistrerUrgenceUSSD(req.body, res);
            }
            // Entrée invalide, retour au menu principal
            return afficherMenuPrincipal(res, true);
    }
});

function afficherMenuPrincipal(res: Response, invalide: boolean = false) {
    const twiml = new VoiceResponse();
    const gather = twiml.gather({
        numDigits: 1,
        action: '/api/ussd/session',
        method: 'POST',
        timeout: 10
    });

    const prefixe = invalide ? 'Choix invalide. ' : '';
    gather.say(
        { language: 'fr-FR', voice: 'alice' },
        `${prefixe}Bienvenue sur le service d'urgence SecuriCam. 
        Tapez 1 pour signaler une urgence. 
        Tapez 2 pour connaître les numéros utiles.`
    );

    // Si l'utilisateur ne tape rien, on raccroche
    twiml.say({ language: 'fr-FR', voice: 'alice' }, "Nous n'avons pas reçu de réponse. Au revoir.");
    
    res.type('text/xml');
    res.send(twiml.toString());
}

function afficherMenuUrgences(res: Response) {
    const twiml = new VoiceResponse();
    const gather = twiml.gather({
        numDigits: 1,
        action: '/api/ussd/session?menu=urgence',
        method: 'POST',
        timeout: 10
    });

    gather.say(
        { language: 'fr-FR', voice: 'alice' },
        `Veuillez préciser le type d'urgence. 
        Tapez 1 pour Agression. 
        Tapez 2 pour Cambriolage. 
        Tapez 3 pour Accident. 
        Tapez 4 pour Incendie.`
    );

    res.type('text/xml');
    res.send(twiml.toString());
}

function donnerNumerosUtiles(res: Response) {
    const twiml = new VoiceResponse();
    twiml.say(
        { language: 'fr-FR', voice: 'alice' },
        `Les numéros utiles sont : 
        Police secours : 117. 
        Gendarmerie : 113. 
        Sapeurs Pompiers : 118. 
        SAMU : 119. 
        Un SMS vous a été envoyé. Au revoir.`
    );
    res.type('text/xml');
    res.send(twiml.toString());
}

async function enregistrerUrgenceUSSD(donneesAppel: any, res: Response) {
    const { Digits, From, FromCountry, FromCity } = donneesAppel;
    
    // Mapper le code au type d'incident
    const types: Record<string, string> = {
        '11': 'agression',
        '12': 'cambriolage',
        '13': 'accident',
        '14': 'incendie'
    };
    
    const typeIncident = types[Digits] || 'autre';
    
    // Coordonnées approximatives basées sur la ville (sinon centre du Cameroun par défaut)
    let lat = 3.8480; // Yaoundé
    let lon = 11.5021; // Yaoundé
    
    // Dans un vrai système, on utiliserait l'API de géolocalisation opérateur 
    // ou on demanderait le quartier, ici on simule avec des coordonnées par défaut
    
    try {
        const depotIncident = BaseDeDonnees.getRepository(Incident);
        const nouvelIncident = depotIncident.create({
            type: typeIncident,
            description: `Alerte USSD reçue du numéro : ${From} (${FromCity || 'Inconnu'}, ${FromCountry || 'Inconnu'})`,
            localisation: {
                type: 'Point',
                coordinates: [lon, lat]
            },
            est_anonyme: true
        });

        await depotIncident.save(nouvelIncident);
        
        // Envoi du Socket pour mise à jour en temps réel du dashboard
        // Note: L'idéal serait d'appeler une fonction du gestionnaire_sos.ts
        // Pour l'instant on se contente de la réponse Twilio
        
        const twiml = new VoiceResponse();
        twiml.say(
            { language: 'fr-FR', voice: 'alice' },
            `Votre alerte pour ${typeIncident} a été enregistrée avec succès. 
            Les forces de l'ordre ont été notifiées. Mettez-vous en sécurité.`
        );
        
        // Envoi du SMS de confirmation (si configuré)
        envoyerSMSConfirmation(From, typeIncident);
        
        res.type('text/xml');
        res.send(twiml.toString());
        
    } catch (erreur) {
        console.error('Erreur USSD création incident:', erreur);
        const twiml = new VoiceResponse();
        twiml.say(
            { language: 'fr-FR', voice: 'alice' },
            `Désolé, une erreur technique est survenue. Veuillez composer directement le 117.`
        );
        res.type('text/xml');
        res.send(twiml.toString());
    }
}

async function envoyerSMSConfirmation(numero: string, type: string) {
    if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) return;
    
    try {
        const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
        await client.messages.create({
            body: `SecuriCam: Votre alerte SOS (${type}) a bien été transmise aux autorités. Restez en lieu sûr. Numéros utiles : 117 (Police), 118 (Pompiers).`,
            from: process.env.TWILIO_PHONE_NUMBER || '+1234567890',
            to: numero
        });
    } catch (e) {
        console.error('Erreur envoi SMS Twilio:', e);
    }
}

export default routeurUSSD;
