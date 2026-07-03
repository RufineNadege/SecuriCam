import { Router } from 'express';
import { ControleurIncident } from '../controleurs/incident_controleur';

const routeur = Router();

// Route pour signaler un incident
routeur.post('/', ControleurIncident.creerIncident);

// Route pour lister les incidents
routeur.get('/', ControleurIncident.obtenirIncidents);

export default routeur;
