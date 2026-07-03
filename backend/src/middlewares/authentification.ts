import { Request, Response, NextFunction } from 'express';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';

// Interface pour étendre l'objet Request d'Express avec l'utilisateur
export interface RequeteAuthentifiee extends Request {
    utilisateur?: DecodedIdToken;
}

export const verifierTokenFirebase = async (req: RequeteAuthentifiee, res: Response, next: NextFunction) => {
    const headerAuth = req.headers.authorization;

    if (!headerAuth || !headerAuth.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Accès non autorisé. Token manquant ou invalide.' });
    }

    const token = headerAuth.split('Bearer ')[1];

    try {
        // En développement local sans Firebase configuré, on peut by-passer pour tester
        if (process.env.NODE_ENV === 'developpement_local') {
            req.utilisateur = { uid: 'utilisateur_test', email: 'test@securicam.cm' } as DecodedIdToken;
            return next();
        }

        const utilisateurDecode = await getAuth().verifyIdToken(token);
        req.utilisateur = utilisateurDecode;
        next();
    } catch (erreur) {
        console.error('Erreur de vérification du token:', erreur);
        return res.status(401).json({ message: 'Token invalide ou expiré.' });
    }
};
