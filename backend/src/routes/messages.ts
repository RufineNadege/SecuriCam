import { Router, Request, Response } from 'express';
import { BaseDeDonnees } from '../configurations/base_de_donnees';
import { MessageChat } from '../modeles/message_chat';

const routeurMessages = Router();

/**
 * GET /api/messages/:utilisateurId
 * Récupère l'historique des messages chiffrés entre la police et un utilisateur.
 */
routeurMessages.get('/:utilisateurId', async (req: Request, res: Response) => {
    try {
        const utilisateurId = req.params.utilisateurId as string;

        const depotMessage = BaseDeDonnees.getRepository(MessageChat);
        
        // On récupère tous les messages où l'utilisateur est soit l'expéditeur, soit le destinataire
        const messages = await depotMessage.find({
            where: [
                { expediteur_id: utilisateurId, destinataire_id: 'police' },
                { expediteur_id: 'police', destinataire_id: utilisateurId }
            ],
            order: {
                timestamp: 'ASC' // Ordre chronologique
            }
        });

        res.status(200).json(messages);
    } catch (erreur) {
        console.error('Erreur lors de la récupération des messages:', erreur);
        res.status(500).json({ message: 'Erreur interne du serveur.' });
    }
});

export default routeurMessages;
