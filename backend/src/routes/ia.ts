import { Router } from 'express';
import { ControleurIA } from '../controleurs/ia_controleur';
import { verifierTokenFirebase } from '../middlewares/authentification';
import multer from 'multer';

// Stockage en mémoire pour passer le buffer directement au microservice Python
const stockageMemoire = multer({ storage: multer.memoryStorage() });

const routeur = Router();

// Route pour analyser un signalement avec NLP (CamemBERT)
routeur.post('/analyser-signalement', verifierTokenFirebase, ControleurIA.analyserTexteIncident);

// Route pour obtenir les prédictions des zones à risque
routeur.get('/zones-a-risque', verifierTokenFirebase, ControleurIA.obtenirZonesARisque);

// Route pour analyser une image avec YOLOv8 (détection de menaces visuelles)
routeur.post('/vision/analyser', stockageMemoire.single('image'), ControleurIA.analyserImageCamera);

export default routeur;
