const { Client } = require('pg');

async function initialiserBase() {
    // 1. Connexion à la base par défaut (postgres) pour créer la nouvelle base
    const clientDefaut = new Client({
        host: 'localhost',
        port: 5432,
        user: 'postgres',
        password: 'postgres', // Mot de passe par défaut
        database: 'postgres',
    });

    try {
        await clientDefaut.connect();
        console.log("Connecté à PostgreSQL avec succès.");
        
        // Vérifier si la base existe déjà
        const res = await clientDefaut.query("SELECT 1 FROM pg_database WHERE datname = 'securicam_db'");
        if (res.rowCount === 0) {
            await clientDefaut.query('CREATE DATABASE securicam_db');
            console.log("Base de données 'securicam_db' créée.");
        } else {
            console.log("La base de données 'securicam_db' existe déjà.");
        }
    } catch (err) {
        console.error("Erreur lors de la création de la base de données:", err.message);
        console.log("Assurez-vous que PostgreSQL est en cours d'exécution et que le mot de passe de l'utilisateur 'postgres' est bien 'postgres'.");
    } finally {
        await clientDefaut.end();
    }

    // 2. Connexion à la nouvelle base pour créer l'extension
    const clientSecuriCam = new Client({
        host: 'localhost',
        port: 5432,
        user: 'postgres',
        password: 'postgres',
        database: 'securicam_db',
    });

    try {
        await clientSecuriCam.connect();
        await clientSecuriCam.query('CREATE EXTENSION IF NOT EXISTS postgis');
        console.log("Extension 'postgis' activée sur 'securicam_db'.");
    } catch (err) {
        console.error("Erreur lors de la création de l'extension PostGIS:", err.message);
        console.log("Assurez-vous que l'installateur PostGIS a été exécuté sur votre système.");
    } finally {
        await clientSecuriCam.end();
    }
}

initialiserBase();
