// =============================================
// CONFIGURATION INITIALE
// =============================================
const URL_SERVEUR = 'http://localhost:3000';
let carte;
let compteurAlertes = 0;
const marqueurs = {};           // Marqueurs des incidents affichés
const marqueursHistorique = {}; // Marqueurs de la période historique
const donneesIncidents = {};    // Données des incidents en mémoire
let marqueurPosition = null;    // Point bleu (ma position)
let positionActuelle = null;    // { lat, lon }
let positionInitialisee = false;
let modeCorrection = false;

// Itinéraires multi-routes
let couchesItineraires = [];
let panneau = null;
let indexRouteActive = 0;
let routesData = [];

// Zones à risque
let modeZonesRisqueActif = false;
let coucheHeatmap = null;
let cerclesZones = [];

// =============================================
// POINT D'ENTRÉE
// =============================================
document.addEventListener('DOMContentLoaded', () => {
    try {
        initialiserCarte();
    } catch (e) {
        console.error("Erreur critique lors de l'initialisation de la carte:", e);
    }
    try {
        connecterWebSocket();
    } catch (e) {
        console.error("Erreur WebSocket:", e);
    }
    chargerFluxAlertes();
});

// =============================================
// 1. CARTE LEAFLET
// =============================================
function initialiserCarte() {
    const centreDefaut = [3.8480, 11.5021]; // Yaoundé, Cameroun

    carte = L.map('map', { zoomControl: false }).setView(centreDefaut, 13);
    L.control.zoom({ position: 'bottomright' }).addTo(carte);

    // Fond satellite hybride Google Maps
    L.tileLayer('http://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
        attribution: 'Map data &copy; Google'
    }).addTo(carte);

    // Position par défaut le temps d'obtenir le GPS
    placerPointBleu(centreDefaut[0], centreDefaut[1], 'Position par défaut (correction disponible →)');

    // Géolocalisation haute précision continue
    if ("geolocation" in navigator) {
        navigator.geolocation.watchPosition(
            (pos) => {
                const lat = pos.coords.latitude;
                const lon = pos.coords.longitude;
                const precision = Math.round(pos.coords.accuracy);
                placerPointBleu(lat, lon, `Votre position (précision : ~${precision} m)`);
                if (!positionInitialisee) {
                    carte.flyTo([lat, lon], 15);
                    positionInitialisee = true;
                }
            },
            (err) => {
                console.warn('Géolocalisation échouée :', err.message);
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
        );
    }

    // Bouton de correction manuelle (toujours visible)
    ajouterBoutonCorrectionManuelle();
}

function placerPointBleu(lat, lon, titre) {
    positionActuelle = { lat, lon };
    if (marqueurPosition) {
        marqueurPosition.setLatLng([lat, lon]);
        marqueurPosition.setPopupContent(`<b style="color:#3b82f6;">${titre}</b>`);
        return;
    }
    const iconeBleu = L.divIcon({
        className: 'my-location-icon',
        html: '<div class="marqueur-interieur-bleu"></div>',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
    });
    marqueurPosition = L.marker([lat, lon], { icon: iconeBleu })
        .addTo(carte)
        .bindPopup(`<b style="color:#3b82f6;">${titre}</b>`);
}

// --- Correction manuelle ---
function ajouterBoutonCorrectionManuelle() {
    const ctrl = L.control({ position: 'topright' });
    ctrl.onAdd = () => {
        const div = L.DomUtil.create('div', 'controle-correction');
        div.innerHTML = `<button id="btn-correction" onclick="basculerModeCorrection()" title="Corriger ma position">📍</button>`;
        L.DomEvent.disableClickPropagation(div);
        return div;
    };
    ctrl.addTo(carte);
}

function basculerModeCorrection() {
    modeCorrection = !modeCorrection;
    const btn = document.getElementById('btn-correction');
    if (modeCorrection) {
        btn.innerHTML = '❌';
        btn.title = 'Annuler la correction';
        btn.classList.add('actif');
        carte.getContainer().style.cursor = 'crosshair';
        carte.once('click', (e) => {
            placerPointBleu(e.latlng.lat, e.latlng.lng, 'Position corrigée manuellement');
            modeCorrection = false;
            btn.innerHTML = '📍';
            btn.title = 'Corriger ma position';
            btn.classList.remove('actif');
            carte.getContainer().style.cursor = '';
        });
    } else {
        btn.innerHTML = '📍';
        btn.title = 'Corriger ma position';
        btn.classList.remove('actif');
        carte.getContainer().style.cursor = '';
        carte.off('click');
    }
}

// =============================================
// 2. WEBSOCKET - TEMPS RÉEL
// =============================================
function connecterWebSocket() {
    const socket = io(URL_SERVEUR);

    socket.on('connect', () => {
        document.getElementById('dot-connexion').classList.add('active');
        document.getElementById('texte-connexion').textContent = 'Serveur en ligne';
    });

    socket.on('disconnect', () => {
        document.getElementById('dot-connexion').classList.remove('active');
        document.getElementById('texte-connexion').textContent = 'Serveur hors ligne';
    });

    socket.on('nouvel_incident', (donnees) => {
        stockerIncident(donnees);
        ajouterAlerteSidebar(donnees, false);
        afficherAlerteGlobale(donnees.type || 'URGENCE');
    });
}

// Fonction pour acquitter l'alerte (arrêter la sirène et masquer l'overlay)
window.acquitterAlerteGlobale = function() {
    const audio = document.getElementById('audio-sirene');
    if (audio) {
        audio.pause();
        audio.currentTime = 0; // Remettre au début
    }
    const overlay = document.getElementById('global-alert-overlay');
    if (overlay) {
        overlay.classList.add('hidden');
    }
};

// =============================================
// 3. CHARGEMENT DU FLUX D'ALERTES
// =============================================
async function chargerFluxAlertes() {
    try {
        const reponse = await fetch(`${URL_SERVEUR}/api/incidents`);
        if (!reponse.ok) return;
        const incidents = await reponse.json();
        incidents.forEach(inc => {
            stockerIncident(inc);
            ajouterAlerteSidebar(inc, true);
        });
    } catch (err) {
        console.error('Erreur chargement alertes :', err);
    }
}

function stockerIncident(incident) {
    const id = incident.id || `temp-${Date.now()}`;
    const lat = incident.latitude || incident.localisation?.coordinates?.[1];
    const lon = incident.longitude || incident.localisation?.coordinates?.[0];
    if (!lat || !lon) return;
    donneesIncidents[id] = { ...incident, id, lat, lon };
    compteurAlertes++;
    document.getElementById('alerts-count').textContent = compteurAlertes;
}

// =============================================
// 4. SIDEBAR - LISTE DES ALERTES
// =============================================
function ajouterAlerteSidebar(incident, estHistorique) {
    const liste = document.getElementById('alerts-list');
    const etatVide = document.querySelector('.empty-state');
    if (etatVide) etatVide.remove();

    const id = incident.id || `temp-${Date.now()}`;
    const lat = incident.latitude || incident.localisation?.coordinates?.[1];
    const lon = incident.longitude || incident.localisation?.coordinates?.[0];
    if (!lat || !lon) return;

    const li = document.createElement('li');
    li.className = 'alert-card';
    li.dataset.id = id;

    const heure = new Date(incident.date_signalement || Date.now())
        .toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const date = new Date(incident.date_signalement || Date.now())
        .toLocaleDateString('fr-FR');

    li.innerHTML = `
        <div class="alert-header">
            <span class="alert-type">🚨 ${(incident.type || 'SOS').toUpperCase()}</span>
            <span class="alert-time">${date} ${heure}</span>
        </div>
        <p class="alert-desc">${incident.description || 'Bouton de panique déclenché.'}</p>
    `;

    li.addEventListener('click', () => afficherIncidentSurCarte(id, lat, lon, incident));

    if (estHistorique) {
        liste.appendChild(li);
    } else {
        liste.insertBefore(li, liste.firstChild);
    }
}

// =============================================
// 5. AFFICHAGE D'UN INCIDENT SUR LA CARTE
// =============================================
function afficherIncidentSurCarte(id, lat, lon, incident) {
    supprimerItineraire();

    if (!marqueurs[id]) {
        const iconeRouge = L.divIcon({
            className: 'pulsing-icon',
            html: '<div class="marqueur-interieur-rouge"></div>',
            iconSize: [20, 20],
            iconAnchor: [10, 10]
        });

        const popupHtml = `
            <div class="popup-incident">
                <h3 class="popup-titre">${(incident.type || 'SOS').toUpperCase()}</h3>
                <p class="popup-desc">${incident.description || 'Signalement d\'urgence.'}</p>
                <p class="popup-coords">📍 ${lat.toFixed(5)}, ${lon.toFixed(5)}</p>
                <button class="btn-itineraire" onclick="tracerItineraire(${lat}, ${lon})">
                    🗺️ Tracer l'itinéraire
                </button>
            </div>
        `;

        marqueurs[id] = L.marker([lat, lon], { icon: iconeRouge })
            .addTo(carte)
            .bindPopup(popupHtml, { maxWidth: 260 });
    }

    carte.flyTo([lat, lon], 17, { animate: true, duration: 1.5 });
    setTimeout(() => { if (marqueurs[id]) marqueurs[id].openPopup(); }, 1600);
}

// =============================================
// 6. ITINÉRAIRE OSRM - Style Google Maps Multi-routes
// =============================================
async function tracerItineraire(latDest, lonDest) {
    supprimerItineraire();

    if (!positionActuelle) {
        alert('Position actuelle inconnue. Utilisez le bouton "Corriger ma position".');
        return;
    }

    const { lat: latDep, lon: lonDep } = positionActuelle;
    const urlOSRM = `https://router.project-osrm.org/route/v1/driving/${lonDep},${latDep};${lonDest},${latDest}?overview=full&geometries=geojson&steps=false&alternatives=true`;

    try {
        const reponse = await fetch(urlOSRM);
        const donnees = await reponse.json();

        if (donnees.code !== 'Ok' || !donnees.routes.length) {
            alert('Impossible de calculer l\'itinéraire. Vérifiez votre connexion internet.');
            return;
        }

        routesData = donnees.routes;
        indexRouteActive = 0;

        // Dessiner les alternatives en premier (en dessous), puis la principale
        const ordreDessin = [...Array(routesData.length).keys()].slice(1).concat([0]);
        ordreDessin.forEach(i => dessinerRoute(routesData[i], i, i === 0));

        // Adapter la vue à la route principale
        const coordsMain = routesData[0].geometry.coordinates.map(([lon, lat]) => [lat, lon]);
        carte.fitBounds(L.polyline(coordsMain).getBounds(), { padding: [80, 80] });

        afficherPanneauRoutes();

    } catch (err) {
        console.error('Erreur OSRM :', err);
        alert('Erreur réseau lors du calcul de l\'itinéraire.');
    }
}

function dessinerRoute(route, index, estActive) {
    const coordonnees = route.geometry.coordinates.map(([lon, lat]) => [lat, lon]);

    const couleurBord      = estActive ? '#1e40af' : '#1f2937';
    const couleurPrincipale = estActive ? '#3b82f6' : '#6b7280';
    const epaisseur        = estActive ? 8 : 6;

    const contour = L.polyline(coordonnees, {
        color: couleurBord, weight: epaisseur + 3,
        opacity: 0.85, lineJoin: 'round', lineCap: 'round'
    }).addTo(carte);

    const ligne = L.polyline(coordonnees, {
        color: couleurPrincipale, weight: epaisseur,
        opacity: 1, lineJoin: 'round', lineCap: 'round'
    }).addTo(carte);

    if (!estActive) {
        const selectionner = () => selectionnerRoute(index);
        contour.on('click', selectionner);
        ligne.on('click', selectionner);
    }

    couchesItineraires.push({ contour, ligne, index });
}

function selectionnerRoute(nouvelIndex) {
    if (nouvelIndex === indexRouteActive) return;

    couchesItineraires.forEach(({ contour, ligne }) => {
        carte.removeLayer(contour);
        carte.removeLayer(ligne);
    });
    couchesItineraires = [];
    indexRouteActive = nouvelIndex;

    // Redessiner : alternatives d'abord, sélectionnée par-dessus
    const ordre = [...Array(routesData.length).keys()]
        .filter(i => i !== nouvelIndex)
        .concat([nouvelIndex]);
    ordre.forEach(i => dessinerRoute(routesData[i], i, i === nouvelIndex));

    mettreAJourPanneauRoutes();
}

function afficherPanneauRoutes() {
    if (panneau) panneau.remove();
    panneau = L.control({ position: 'bottomleft' });
    panneau.onAdd = () => {
        const div = L.DomUtil.create('div', 'panneau-itineraire');
        div.id = 'panneau-routes-conteneur';
        div.innerHTML = genererHtmlPanneau();
        L.DomEvent.disableClickPropagation(div);
        return div;
    };
    panneau.addTo(carte);
}

function mettreAJourPanneauRoutes() {
    const conteneur = document.getElementById('panneau-routes-conteneur');
    if (conteneur) conteneur.innerHTML = genererHtmlPanneau();
}

function genererHtmlPanneau() {
    const lignes = routesData.map((route, index) => {
        const duree    = formaterDuree(route.duration);
        const distance = formaterDistance(route.distance);
        const estActive = index === indexRouteActive;
        const libelle  = index === 0 ? 'Trajet le plus rapide' : `Alternative ${index}`;

        return `
            <div class="itin-route-ligne ${estActive ? 'active' : ''}" onclick="selectionnerRoute(${index})">
                <span class="itin-icone">${estActive ? '🚗' : '↩️'}</span>
                <div class="itin-infos">
                    <span class="itin-label">${libelle}</span>
                    <span class="itin-duree">${duree}</span>
                    <span class="itin-distance">${distance}</span>
                </div>
                ${estActive ? '<span class="itin-actif-badge">Sélectionné</span>' : ''}
            </div>
        `;
    }).join('');

    return `
        <div class="panneau-routes">
            <div class="panneau-routes-entete">
                <span>Itinéraires disponibles</span>
                <button class="itin-fermer" onclick="supprimerItineraire()">×</button>
            </div>
            ${lignes}
        </div>
    `;
}

function supprimerItineraire() {
    couchesItineraires.forEach(({ contour, ligne }) => {
        carte.removeLayer(contour);
        carte.removeLayer(ligne);
    });
    couchesItineraires = [];
    routesData = [];
    if (panneau) { panneau.remove(); panneau = null; }
}

function formaterDuree(secondes) {
    if (secondes < 60) return `${Math.round(secondes)} sec`;
    const minutes = Math.round(secondes / 60);
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

function formaterDistance(metres) {
    if (metres < 1000) return `${Math.round(metres)} m`;
    return `${(metres / 1000).toFixed(1)} km`;
}

// =============================================
// 7. PARAMÈTRES - AFFICHAGE HISTORIQUE
// =============================================
async function afficherHistoriquePeriode() {
    const periode = document.getElementById('selecteur-periode').value;
    if (!periode) { alert('Veuillez sélectionner une période.'); return; }

    effacerMarqueursHistorique();

    try {
        const reponse = await fetch(`${URL_SERVEUR}/api/incidents?periode=${periode}`);
        if (!reponse.ok) return;
        const incidents = await reponse.json();

        incidents.forEach(inc => {
            const lat = inc.latitude || inc.localisation?.coordinates?.[1];
            const lon = inc.longitude || inc.localisation?.coordinates?.[0];
            if (!lat || !lon) return;

            const icone = L.divIcon({
                className: 'pulsing-icon',
                html: '<div class="marqueur-interieur-rouge" style="opacity:0.55;width:14px;height:14px;"></div>',
                iconSize: [14, 14], iconAnchor: [7, 7]
            });

            marqueursHistorique[inc.id] = L.marker([lat, lon], { icon: icone })
                .addTo(carte)
                .bindPopup(`
                    <div class="popup-incident">
                        <h3 class="popup-titre">${(inc.type || 'SOS').toUpperCase()}</h3>
                        <p class="popup-coords">📅 ${new Date(inc.date_signalement).toLocaleDateString('fr-FR')}</p>
                    </div>
                `);
        });

        if (Object.keys(marqueursHistorique).length > 0) {
            const groupe = L.featureGroup(Object.values(marqueursHistorique));
            carte.fitBounds(groupe.getBounds().pad(0.2));
        }
    } catch (err) {
        console.error('Erreur historique :', err);
    }
}

function effacerMarqueursHistorique() {
    Object.values(marqueursHistorique).forEach(m => carte.removeLayer(m));
    Object.keys(marqueursHistorique).forEach(k => delete marqueursHistorique[k]);
    supprimerItineraire();
}

// =============================================
// 8. ZONES À RISQUE (Heatmap & Clusters)
// =============================================
async function basculerZonesRisque() {
    modeZonesRisqueActif = !modeZonesRisqueActif;
    const btn = document.getElementById('nav-zones-risque');

    if (modeZonesRisqueActif) {
        btn.classList.add('actif');
        await chargerZonesRisque();
    } else {
        btn.classList.remove('actif');
        effacerZonesRisque();
    }
}

async function chargerZonesRisque() {
    effacerZonesRisque();
    
    try {
        const reponse = await fetch(`${URL_SERVEUR}/api/zones-risque?periode=30`);
        if (!reponse.ok) throw new Error('Erreur API Zones à Risque');
        
        const donnees = await reponse.json();
        const zones = donnees.zones;

        if (!zones || zones.length === 0) {
            console.log('Aucune zone à risque détectée.');
            return;
        }

        // 1. Préparation des données pour le Heatmap
        // Format pour leaflet.heat : [lat, lon, intensité]
        const pointsHeatmap = zones.map(z => [
            z.centroide.lat, 
            z.centroide.lon, 
            z.score / 100 // Intensité normalisée entre 0 et 1
        ]);

        // 2. Création de la couche Heatmap
        coucheHeatmap = L.heatLayer(pointsHeatmap, {
            radius: 40,
            blur: 30,
            maxZoom: 14,
            max: 1.0,
            gradient: {
                0.4: 'lime',
                0.65: 'yellow',
                1.0: 'red'
            }
        }).addTo(carte);

        // 3. Dessin des cercles interactifs par-dessus
        zones.forEach(z => {
            let couleur = '#10b981'; // Vert par défaut
            if (z.niveau === 'critique') couleur = '#ef4444'; // Rouge
            else if (z.niveau === 'eleve') couleur = '#f97316'; // Orange foncé
            else if (z.niveau === 'modere') couleur = '#f59e0b'; // Orange clair

            const cercle = L.circle([z.centroide.lat, z.centroide.lon], {
                color: couleur,
                fillColor: couleur,
                fillOpacity: 0.1,
                weight: 2,
                dashArray: '5, 5',
                radius: z.rayonMetres
            }).addTo(carte);

            cercle.bindPopup(`
                <div class="popup-incident">
                    <h3 class="popup-titre" style="color:${couleur}">⚠️ Zone ${z.niveau.toUpperCase()}</h3>
                    <p class="popup-desc">Score de risque : <strong>${z.score}/100</strong></p>
                    <p class="popup-desc">Incidents récents : <strong>${z.nombreIncidents}</strong></p>
                    <p class="popup-desc">Type dominant : <strong>${z.typeDominant.toUpperCase()}</strong></p>
                    <p class="popup-coords">Rayon de sécurité : ${Math.round(z.rayonMetres)}m</p>
                </div>
            `);

            cerclesZones.push(cercle);
        });

        // Ajuster la vue si on est trop loin
        if (zones.length > 0) {
            carte.flyTo([zones[0].centroide.lat, zones[0].centroide.lon], 13);
        }

    } catch (erreur) {
        console.error('Erreur lors du chargement des zones à risque:', erreur);
    }
}

function effacerZonesRisque() {
    if (coucheHeatmap) {
        carte.removeLayer(coucheHeatmap);
        coucheHeatmap = null;
    }
    cerclesZones.forEach(c => carte.removeLayer(c));
    cerclesZones = [];
}

// =============================================
// 9. NAVIGATION - PANNEAU PARAMÈTRES
// =============================================
function basculerPanneau(idPanneau) {
    document.getElementById(idPanneau).classList.toggle('cache');
}

// =============================================
// 10. ALERTE FLASH ÉCRAN
// =============================================
function afficherAlerteGlobale(type) {
    const overlay = document.getElementById('global-alert-overlay');
    document.getElementById('global-alert-message').textContent = `Type d'incident : ${type.toUpperCase()}`;
    overlay.classList.remove('hidden');
    
    // Jouer la sirène en boucle (si le navigateur l'autorise)
    const audio = document.getElementById('audio-sirene');
    if (audio) {
        audio.play().catch(e => console.warn("Lecture audio bloquée par le navigateur, un clic de l'utilisateur est requis : ", e));
    }
}
