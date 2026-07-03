import 'reflect-metadata';
import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { BaseDeDonnees } from './configurations/base_de_donnees';
import { Server } from 'socket.io';

const app = express();

// Instance Socket.io globale (accessible depuis les services)
export let ioGlobal: Server | null = null;
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(cors());
app.use(helmet());
app.use(compression());
app.use(express.json());

import routeurPrincipal from './routes/index';

// Routes de base
app.use('/api', routeurPrincipal);

app.get('/', (req: Request, res: Response) => {
    res.json({ message: 'Bienvenue sur l\'API SecuriCam' });
});

import { createServer } from 'http';
import { initialiserSockets } from './sockets/index';
import { initialiserFirebase } from './services/firebase_service';

// Initialisation de la base de données et lancement du serveur
const demarrerServeur = async () => {
    try {
        await BaseDeDonnees.initialize();
        console.log('Base de données connectée avec succès.');
        
        // Initialisation de Firebase
        initialiserFirebase();
        
        // Création du serveur HTTP
        const serveurHttp = createServer(app);
        
        // Initialisation de Socket.io
        const io = new Server(serveurHttp, {
            cors: {
                origin: '*', // En production, spécifier l'origine (ex: app Flutter)
                methods: ['GET', 'POST']
            }
        });
        
        // Rendre l'instance io accessible globalement (pour les services)
        ioGlobal = io;
        
        // Configuration des événements Socket.io
        initialiserSockets(io);
        
        serveurHttp.listen(PORT, () => {
            console.log(`Serveur en cours d'exécution sur le port ${PORT}`);
            console.log('Socket.io est prêt à recevoir des connexions temps réel.');
        });
    } catch (erreur) {
        console.error('Erreur lors du démarrage du serveur:', erreur);
        process.exit(1);
    }
};

demarrerServeur();
