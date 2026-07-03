import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { Utilisateur } from '../modeles/utilisateur';
import { Incident } from '../modeles/incident';
import { TokenFCM } from '../modeles/token_fcm';
import { MessageChat } from '../modeles/message_chat';

dotenv.config();

export const BaseDeDonnees = new DataSource({
    type: 'postgres',
    host: process.env.BD_HOTE || 'localhost',
    port: parseInt(process.env.BD_PORT || '5432'),
    username: process.env.BD_UTILISATEUR || 'postgres',
    password: process.env.BD_MOT_DE_PASSE || 'postgres',
    database: process.env.BD_NOM || 'securicam_db',
    synchronize: true, // true uniquement pour le développement (crée les tables automatiquement)
    logging: false,
    entities: [Utilisateur, Incident, TokenFCM, MessageChat],
    subscribers: [],
    migrations: [],
});
