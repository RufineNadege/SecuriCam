import { Request, Response } from 'express';
import { BaseDeDonnees } from '../configurations/base_de_donnees';
import { Incident } from '../modeles/incident';

export class ControleurIncident {
    // Créer un nouvel incident
    static async creerIncident(req: Request, res: Response) {
        try {
            const { type, description, latitude, longitude, est_anonyme } = req.body;

            const depotIncident = BaseDeDonnees.getRepository(Incident);
            
            const nouvelIncident = new Incident();
            nouvelIncident.type = type;
            nouvelIncident.description = description;
            // Point (Longitude Latitude) - Format GeoJSON pour TypeORM PostGIS
            nouvelIncident.localisation = { type: 'Point', coordinates: [longitude, latitude] };
            nouvelIncident.est_anonyme = est_anonyme !== undefined ? est_anonyme : true;

            await depotIncident.save(nouvelIncident);

            res.status(201).json({ message: 'Incident signalé avec succès', incident: nouvelIncident });
        } catch (erreur) {
            console.error('Erreur lors de la création de l\'incident:', erreur);
            res.status(500).json({ message: 'Erreur interne du serveur' });
        }
    }

    // Récupérer les incidents (avec filtre période optionnel)
    static async obtenirIncidents(req: Request, res: Response) {
        try {
            const { periode } = req.query;
            const depotIncident = BaseDeDonnees.getRepository(Incident);

            // Construction du filtre de date selon la période
            let dateDebut: Date | null = null;

            if (periode && periode !== 'tout') {
                const maintenant = new Date();
                
                if (periode === '24h') {
                    dateDebut = new Date(maintenant.getTime() - 24 * 60 * 60 * 1000);
                } else if (periode === 'semaine' || periode === '7') {
                    dateDebut = new Date(maintenant.getTime() - 7 * 24 * 60 * 60 * 1000);
                } else if (periode === 'mois' || periode === '30') {
                    dateDebut = new Date(maintenant.getTime() - 30 * 24 * 60 * 60 * 1000);
                } else if (periode === '90') {
                    dateDebut = new Date(maintenant.getTime() - 90 * 24 * 60 * 60 * 1000);
                } else if (periode === '365') {
                    dateDebut = new Date(maintenant.getTime() - 365 * 24 * 60 * 60 * 1000);
                }
            }

            let requete = depotIncident.createQueryBuilder('incident')
                .orderBy('incident.date_signalement', 'DESC');

            if (dateDebut) {
                requete = requete.where('incident.date_signalement >= :dateDebut', { dateDebut });
            }

            const incidents = await requete.getMany();
            res.status(200).json(incidents);
        } catch (erreur) {
            console.error('Erreur lors de la récupération des incidents:', erreur);
            res.status(500).json({ message: 'Erreur interne du serveur' });
        }
    }
}
