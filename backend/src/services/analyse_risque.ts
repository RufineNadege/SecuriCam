import { BaseDeDonnees } from '../configurations/base_de_donnees';
import { Incident } from '../modeles/incident';

// =============================================
// Types
// =============================================
interface PointGeo {
    lat: number;
    lon: number;
}

interface ZoneRisque {
    centroide: PointGeo;
    score: number;         // 0-100 (100 = très dangereux)
    niveau: 'critique' | 'eleve' | 'modere' | 'faible';
    nombreIncidents: number;
    typeDominant: string;
    rayonMetres: number;
}

interface IncidentBrut {
    lat: number;
    lon: number;
    type: string;
    date_signalement: Date;
}

// =============================================
// Calcul de distance Haversine (en mètres)
// =============================================
function calculerDistance(p1: PointGeo, p2: PointGeo): number {
    const R = 6371000; // Rayon de la Terre en mètres
    const phi1 = (p1.lat * Math.PI) / 180;
    const phi2 = (p2.lat * Math.PI) / 180;
    const deltaPhi = ((p2.lat - p1.lat) * Math.PI) / 180;
    const deltaLambda = ((p2.lon - p1.lon) * Math.PI) / 180;

    const a =
        Math.sin(deltaPhi / 2) ** 2 +
        Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// =============================================
// Algorithme de clustering spatial K-means
// =============================================
function clusteriserIncidents(incidents: IncidentBrut[], k: number): IncidentBrut[][] {
    if (incidents.length === 0) return [];
    const nbClusters = Math.min(k, incidents.length);

    // Initialisation des centroïdes (k premiers incidents distincts)
    let centroides: PointGeo[] = incidents.slice(0, nbClusters).map(i => ({ lat: i.lat, lon: i.lon }));
    let clusters: IncidentBrut[][] = [];
    const MAX_ITERATIONS = 20;

    for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
        clusters = Array.from({ length: nbClusters }, () => []);

        // Affectation : chaque incident va au centroïde le plus proche
        for (const incident of incidents) {
            let indexMin = 0;
            let distanceMin = Infinity;
            const point: PointGeo = { lat: incident.lat, lon: incident.lon };

            centroides.forEach((c, i) => {
                const d = calculerDistance(point, c);
                if (d < distanceMin) { distanceMin = d; indexMin = i; }
            });
            clusters[indexMin].push(incident);
        }

        // Mise à jour des centroïdes
        const nouveauxCentroides: PointGeo[] = centroides.map((c, i) => {
            if (clusters[i].length === 0) return c;
            return {
                lat: clusters[i].reduce((s, p) => s + p.lat, 0) / clusters[i].length,
                lon: clusters[i].reduce((s, p) => s + p.lon, 0) / clusters[i].length
            };
        });

        // Vérifier la convergence
        const converge = nouveauxCentroides.every((nc, i) =>
            calculerDistance(nc, centroides[i]) < 1 // moins de 1 mètre de déplacement
        );
        centroides = nouveauxCentroides;
        if (converge) break;
    }

    return clusters.filter(c => c.length > 0);
}

// =============================================
// Calcul du score de risque d'un cluster
// =============================================
function calculerScoreRisque(cluster: IncidentBrut[], periodeJours: number): number {
    if (cluster.length === 0) return 0;

    const maintenant = Date.now();
    let score = 0;

    // Poids par type d'incident
    const poidsType: Record<string, number> = {
        'agression': 10,
        'cambriolage': 8,
        'incendie': 7,
        'accident': 5,
        'autre': 3
    };

    for (const inc of cluster) {
        const ageJours = (maintenant - new Date(inc.date_signalement).getTime()) / (1000 * 86400);
        const decroissance = Math.max(0, 1 - ageJours / periodeJours); // Plus récent = plus lourd
        const poids = poidsType[inc.type] ?? 3;
        score += poids * decroissance;
    }

    // Normaliser sur 100
    const scoreMax = cluster.length * 10;
    return Math.min(100, Math.round((score / scoreMax) * 100));
}

// =============================================
// Déterminer le rayon du cluster (m)
// =============================================
function calculerRayon(cluster: IncidentBrut[], centroide: PointGeo): number {
    if (cluster.length <= 1) return 300;
    let maxDist = 0;
    for (const inc of cluster) {
        const d = calculerDistance({ lat: inc.lat, lon: inc.lon }, centroide);
        if (d > maxDist) maxDist = d;
    }
    return Math.min(Math.max(maxDist + 100, 200), 2000); // Entre 200m et 2km
}

// =============================================
// Fonction principale exportée
// =============================================
export async function analyserZonesRisque(periodeJours: number): Promise<ZoneRisque[]> {
    const depotIncident = BaseDeDonnees.getRepository(Incident);
    const dateDebut = new Date(Date.now() - periodeJours * 24 * 3600 * 1000);

    // Récupérer les incidents de la période avec leurs coordonnées
    const incidents = await depotIncident
        .createQueryBuilder('incident')
        .select([
            'incident.type',
            'incident.date_signalement',
            'ST_X(incident.localisation) as lon',
            'ST_Y(incident.localisation) as lat'
        ])
        .where('incident.date_signalement >= :dateDebut', { dateDebut })
        .getRawMany();

    if (incidents.length === 0) return [];

    const incidentsBruts: IncidentBrut[] = incidents.map((i: any) => ({
        lat: parseFloat(i.lat),
        lon: parseFloat(i.lon),
        type: i.incident_type,
        date_signalement: new Date(i.incident_date_signalement)
    }));

    // Nombre de clusters adaptatif (1 cluster pour 3 incidents, max 15)
    const k = Math.min(15, Math.max(1, Math.floor(incidentsBruts.length / 3)));
    const clusters = clusteriserIncidents(incidentsBruts, k);

    // Construire les zones à risque
    const zonesRisque: ZoneRisque[] = clusters
        .map((cluster): ZoneRisque => {
            const centroide: PointGeo = {
                lat: cluster.reduce((s, i) => s + i.lat, 0) / cluster.length,
                lon: cluster.reduce((s, i) => s + i.lon, 0) / cluster.length
            };

            const score = calculerScoreRisque(cluster, periodeJours);

            // Compter les types pour trouver le dominant
            const compteurTypes: Record<string, number> = {};
            cluster.forEach(i => { compteurTypes[i.type] = (compteurTypes[i.type] || 0) + 1; });
            const typeDominant = Object.entries(compteurTypes)
                .sort((a, b) => b[1] - a[1])[0][0];

            let niveau: ZoneRisque['niveau'];
            if (score >= 75) niveau = 'critique';
            else if (score >= 50) niveau = 'eleve';
            else if (score >= 25) niveau = 'modere';
            else niveau = 'faible';

            return {
                centroide,
                score,
                niveau,
                nombreIncidents: cluster.length,
                typeDominant,
                rayonMetres: calculerRayon(cluster, centroide)
            };
        })
        .filter(z => z.nombreIncidents >= 1)
        .sort((a, b) => b.score - a.score); // Plus dangereux en premier

    return zonesRisque;
}
