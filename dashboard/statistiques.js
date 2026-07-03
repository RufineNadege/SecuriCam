// =============================================
// CONFIGURATION
// =============================================
const URL_SERVEUR_STATS = 'http://localhost:3000';

// Palette de couleurs cyber/police
const COULEURS = {
    rouge:    'rgba(239, 68, 68, 0.85)',
    bleu:     'rgba(59, 130, 246, 0.85)',
    vert:     'rgba(16, 185, 129, 0.85)',
    orange:   'rgba(245, 158, 11, 0.85)',
    violet:   'rgba(139, 92, 246, 0.85)',
    rose:     'rgba(236, 72, 153, 0.85)',
    cyan:     'rgba(6, 182, 212, 0.85)',
};

const COULEURS_BORD = {
    rouge:    'rgba(239, 68, 68, 1)',
    bleu:     'rgba(59, 130, 246, 1)',
    vert:     'rgba(16, 185, 129, 1)',
    orange:   'rgba(245, 158, 11, 1)',
    violet:   'rgba(139, 92, 246, 1)',
    rose:     'rgba(236, 72, 153, 1)',
    cyan:     'rgba(6, 182, 212, 1)',
};

// Références aux instances de graphiques (pour mise à jour)
let instanceParJour = null;
let instanceParType = null;
let instanceParStatut = null;
let instanceParHeure = null;

// Options communes Chart.js (thème sombre)
const optionsCommunes = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
        legend: {
            labels: {
                color: '#94a3b8',
                font: { family: 'Inter', size: 11 },
                padding: 16
            }
        },
        tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            titleColor: '#f8fafc',
            bodyColor: '#94a3b8',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            cornerRadius: 8
        }
    },
    scales: {
        x: {
            ticks: { color: '#64748b', font: { family: 'Inter', size: 10 } },
            grid: { color: 'rgba(255,255,255,0.05)' }
        },
        y: {
            ticks: { color: '#64748b', font: { family: 'Inter', size: 10 } },
            grid: { color: 'rgba(255,255,255,0.05)' },
            beginAtZero: true
        }
    }
};

// =============================================
// POINT D'ENTRÉE
// =============================================
document.addEventListener('DOMContentLoaded', () => {
    chargerStatistiques();
});

// =============================================
// CHARGEMENT ET TRAITEMENT DES DONNÉES
// =============================================
async function chargerStatistiques() {
    const periode = document.getElementById('filtre-periode').value;
    const url = periode === 'tout'
        ? `${URL_SERVEUR_STATS}/api/incidents`
        : `${URL_SERVEUR_STATS}/api/incidents?periode=${periode}`;

    try {
        const reponse = await fetch(url);
        if (!reponse.ok) throw new Error('Erreur serveur');
        const incidents = await reponse.json();

        traiterEtAfficher(incidents);

        const maintenant = new Date().toLocaleString('fr-FR');
        document.getElementById('texte-derniere-maj').textContent = `Dernière mise à jour : ${maintenant}`;
    } catch (erreur) {
        console.error('Erreur chargement statistiques:', erreur);
    }
}

function traiterEtAfficher(incidents) {
    // --- Métriques résumé ---
    const total = incidents.length;
    const enAttente = incidents.filter(i => i.statut === 'en_attente').length;
    const traites = incidents.filter(i => i.statut === 'resolu' || i.statut === 'traite').length;

    document.getElementById('val-total').textContent = total;
    document.getElementById('val-en-attente').textContent = enAttente;
    document.getElementById('val-traites').textContent = traites;

    // --- Jour le plus actif ---
    const compteurParJour = {};
    incidents.forEach(inc => {
        const jour = new Date(inc.date_signalement).toLocaleDateString('fr-FR');
        compteurParJour[jour] = (compteurParJour[jour] || 0) + 1;
    });
    const jourPic = Object.keys(compteurParJour).reduce((a, b) => compteurParJour[a] > compteurParJour[b] ? a : b, '—');
    document.getElementById('val-pic').textContent = jourPic === '—' ? '—' : `${jourPic} (${compteurParJour[jourPic]})`;

    // --- Données par type ---
    const parType = {};
    incidents.forEach(inc => {
        const type = inc.type || 'Inconnu';
        parType[type] = (parType[type] || 0) + 1;
    });

    // --- Données par statut ---
    const parStatut = {};
    incidents.forEach(inc => {
        const statut = inc.statut || 'inconnu';
        parStatut[statut] = (parStatut[statut] || 0) + 1;
    });

    // --- Données par heure ---
    const parHeure = Array(24).fill(0);
    incidents.forEach(inc => {
        const heure = new Date(inc.date_signalement).getHours();
        parHeure[heure]++;
    });

    // --- Données par jour (trié chronologiquement) ---
    const joursTries = Object.keys(compteurParJour).sort((a, b) => {
        return new Date(a.split('/').reverse().join('-')) - new Date(b.split('/').reverse().join('-'));
    });

    // Afficher les graphiques
    afficherGraphiqueParJour(joursTries, joursTries.map(j => compteurParJour[j]));
    afficherGraphiqueParType(Object.keys(parType), Object.values(parType));
    afficherGraphiqueParStatut(Object.keys(parStatut), Object.values(parStatut));
    afficherGraphiqueParHeure(parHeure);
}

// =============================================
// GRAPHIQUES
// =============================================

function detruireInstance(instance) {
    if (instance) instance.destroy();
}

// Graphique 1 : Alertes par jour (barres)
function afficherGraphiqueParJour(etiquettes, donnees) {
    detruireInstance(instanceParJour);
    const ctx = document.getElementById('graphique-par-jour').getContext('2d');
    instanceParJour = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: etiquettes,
            datasets: [{
                label: 'Nombre d\'alertes',
                data: donnees,
                backgroundColor: COULEURS.rouge,
                borderColor: COULEURS_BORD.rouge,
                borderWidth: 1,
                borderRadius: 4,
            }]
        },
        options: {
            ...optionsCommunes,
            plugins: {
                ...optionsCommunes.plugins,
                legend: { display: false }
            }
        }
    });
}

// Graphique 2 : Répartition par type (camembert)
function afficherGraphiqueParType(etiquettes, donnees) {
    detruireInstance(instanceParType);
    const ctx = document.getElementById('graphique-par-type').getContext('2d');
    const paletteTypes = [COULEURS.rouge, COULEURS.orange, COULEURS.violet, COULEURS.cyan, COULEURS.rose];
    const paletteTypesBord = [COULEURS_BORD.rouge, COULEURS_BORD.orange, COULEURS_BORD.violet, COULEURS_BORD.cyan, COULEURS_BORD.rose];

    instanceParType = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: etiquettes,
            datasets: [{
                data: donnees,
                backgroundColor: paletteTypes.slice(0, etiquettes.length),
                borderColor: paletteTypesBord.slice(0, etiquettes.length),
                borderWidth: 2,
                hoverOffset: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: '#94a3b8',
                        font: { family: 'Inter', size: 11 },
                        padding: 12
                    }
                },
                tooltip: optionsCommunes.plugins.tooltip
            }
        }
    });
}

// Graphique 3 : Répartition par statut (camembert)
function afficherGraphiqueParStatut(etiquettes, donnees) {
    detruireInstance(instanceParStatut);
    const ctx = document.getElementById('graphique-par-statut').getContext('2d');
    const paletteStatuts = [COULEURS.orange, COULEURS.vert, COULEURS.bleu, COULEURS.rouge];
    const paletteStatutsBord = [COULEURS_BORD.orange, COULEURS_BORD.vert, COULEURS_BORD.bleu, COULEURS_BORD.rouge];

    instanceParStatut = new Chart(ctx, {
        type: 'pie',
        data: {
            labels: etiquettes,
            datasets: [{
                data: donnees,
                backgroundColor: paletteStatuts.slice(0, etiquettes.length),
                borderColor: paletteStatutsBord.slice(0, etiquettes.length),
                borderWidth: 2,
                hoverOffset: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: '#94a3b8',
                        font: { family: 'Inter', size: 11 },
                        padding: 12
                    }
                },
                tooltip: optionsCommunes.plugins.tooltip
            }
        }
    });
}

// Graphique 4 : Heures de pointe (courbe)
function afficherGraphiqueParHeure(parHeure) {
    detruireInstance(instanceParHeure);
    const ctx = document.getElementById('graphique-par-heure').getContext('2d');
    const etiquettesHeures = Array.from({ length: 24 }, (_, h) => `${h}h`);

    instanceParHeure = new Chart(ctx, {
        type: 'line',
        data: {
            labels: etiquettesHeures,
            datasets: [{
                label: 'Alertes',
                data: parHeure,
                borderColor: COULEURS_BORD.bleu,
                backgroundColor: 'rgba(59, 130, 246, 0.15)',
                fill: true,
                tension: 0.4,
                pointBackgroundColor: COULEURS_BORD.bleu,
                pointRadius: 4,
                pointHoverRadius: 7,
            }]
        },
        options: {
            ...optionsCommunes,
            plugins: {
                ...optionsCommunes.plugins,
                legend: { display: false }
            }
        }
    });
}
