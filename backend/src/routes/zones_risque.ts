import { Router, Request, Response } from 'express';
import { analyserZonesRisque } from '../services/analyse_risque';

const routeurZonesRisque = Router();

/**
 * GET /api/zones-risque?periode=30
 * Retourne les zones à risque calculées sur la période donnée (en jours).
 */
routeurZonesRisque.get('/', async (req: Request, res: Response) => {
    try {
        const periodeJours = parseInt(req.query.periode as string) || 30;

        if (periodeJours < 1 || periodeJours > 365) {
            return res.status(400).json({ message: 'La période doit être comprise entre 1 et 365 jours.' });
        }

        const zones = await analyserZonesRisque(periodeJours);

        res.status(200).json({
            periode_jours: periodeJours,
            nombre_zones: zones.length,
            zones
        });
    } catch (erreur) {
        console.error('Erreur lors de l\'analyse des zones à risque:', erreur);
        res.status(500).json({ message: 'Erreur interne du serveur.' });
    }
});

export default routeurZonesRisque;
