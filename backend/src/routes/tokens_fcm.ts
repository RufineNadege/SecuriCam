import { Router, Request, Response } from 'express';
import { BaseDeDonnees } from '../configurations/base_de_donnees';
import { TokenFCM } from '../modeles/token_fcm';

const routeurTokensFCM = Router();

/**
 * Route POST /api/tokens-fcm
 * Enregistre ou met à jour le token FCM d'un appareil et sa position.
 */
routeurTokensFCM.post('/', async (req: Request, res: Response) => {
    try {
        const { token, lat, lon, appareil_id } = req.body;

        if (!token || lat === undefined || lon === undefined) {
            return res.status(400).json({ message: 'token, lat et lon sont requis.' });
        }

        const depotToken = BaseDeDonnees.getRepository(TokenFCM);
        
        let tokenExistant = await depotToken.findOne({ where: { token } });

        if (tokenExistant) {
            // Mettre à jour la localisation
            tokenExistant.localisation = {
                type: 'Point',
                coordinates: [lon, lat] // [longitude, latitude] pour GeoJSON
            };
            tokenExistant.appareil_id = appareil_id || tokenExistant.appareil_id;
            await depotToken.save(tokenExistant);
        } else {
            // Créer un nouveau token
            const nouveauToken = depotToken.create({
                token,
                localisation: {
                    type: 'Point',
                    coordinates: [lon, lat]
                },
                appareil_id
            });
            await depotToken.save(nouveauToken);
        }

        res.status(200).json({ message: 'Token enregistré avec succès.' });
    } catch (erreur) {
        console.error('Erreur lors de l\'enregistrement du token FCM:', erreur);
        res.status(500).json({ message: 'Erreur interne du serveur.' });
    }
});

export default routeurTokensFCM;
