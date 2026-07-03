import { Router } from 'express';
import routesIncidents from './incidents';
import routesTwilio from './twilio';
import routesIA from './ia';
import routesZonesRisque from './zones_risque';
import routesUSSD from './ussd';
import routesTokensFCM from './tokens_fcm';
import routesMessages from './messages';

const routeurPrincipal = Router();

// Préfixer toutes les routes d'incidents avec /api/incidents
routeurPrincipal.use('/incidents', routesIncidents);

// Préfixer les webhooks Twilio
routeurPrincipal.use('/twilio', routesTwilio);

// Préfixer les routes d'Intelligence Artificielle
routeurPrincipal.use('/ia', routesIA);

// Préfixer les routes des zones à risque
routeurPrincipal.use('/zones-risque', routesZonesRisque);

// Préfixer les routes USSD Twilio
routeurPrincipal.use('/ussd', routesUSSD);

// Préfixer les routes des tokens FCM
routeurPrincipal.use('/tokens-fcm', routesTokensFCM);

// Préfixer les routes des messages
routeurPrincipal.use('/messages', routesMessages);

// Vous pouvez ajouter d'autres routes ici, comme :
// routeurPrincipal.use('/utilisateurs', routesUtilisateurs);

export default routeurPrincipal;
