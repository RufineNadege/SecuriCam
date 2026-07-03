import { Request, Response } from 'express';
import { ServiceIA } from '../services/ia_service';
import multer from 'multer';

export class ControleurIA {
    static async analyserTexteIncident(req: Request, res: Response) {
        try {
            const { description } = req.body;
            if (!description) {
                return res.status(400).json({ message: 'La description est requise pour l\'analyse NLP.' });
            }

            const resultatNlp = await ServiceIA.analyserAvecCamemBERT(description);
            res.status(200).json(resultatNlp);
        } catch (erreur) {
            console.error('Erreur lors de l\'analyse NLP:', erreur);
            res.status(500).json({ message: 'Erreur de communication avec le microservice IA.' });
        }
    }

    static async obtenirZonesARisque(req: Request, res: Response) {
        try {
            const zones = await ServiceIA.predireZonesARisque();
            res.status(200).json({ zones });
        } catch (erreur) {
            console.error('Erreur lors de la prédiction des zones:', erreur);
            res.status(500).json({ message: 'Erreur de communication avec le microservice IA.' });
        }
    }

    static async analyserImageCamera(req: Request, res: Response) {
        try {
            const fichier = (req as any).file;
            if (!fichier) {
                return res.status(400).json({ message: 'Aucune image fournie.' });
            }

            const resultat = await ServiceIA.analyserImage(
                fichier.buffer,
                fichier.originalname,
                fichier.mimetype
            );

            // Si une menace est détectée, enrichir la réponse avec le niveau d'alerte
            if (resultat.menace_detectee) {
                console.log(`[YOLO] Menace détectée ! Gravité: ${resultat.gravite}`);
            }

            res.status(200).json(resultat);
        } catch (erreur) {
            console.error('Erreur lors de l\'analyse vision:', erreur);
            res.status(500).json({ message: 'Erreur lors de l\'analyse de l\'image.' });
        }
    }
}
