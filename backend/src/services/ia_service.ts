// Ce service communique avec notre microservice Python dédié à l'IA

export class ServiceIA {
    private static IA_URL = process.env.IA_MICROSERVICE_URL || 'http://127.0.0.1:8000';

    static async analyserAvecCamemBERT(texte: string): Promise<any> {
        try {
            const reponse = await fetch(`${this.IA_URL}/api/ia/nlp/analyser`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ texte })
            });
            
            if (!reponse.ok) throw new Error('Erreur API IA');
            return await reponse.json();
        } catch (erreur) {
            console.warn('[Service IA] Le microservice Python est-il lancé ? Retour de fausses données (Mock).');
            // Retour factice si le serveur Python n'est pas lancé
            return {
                gravite: 'elevee',
                entites: ['Yaoundé', 'arme blanche'],
                categorie_suggeree: 'agression'
            };
        }
    }

    static async predireZonesARisque(): Promise<any> {
        try {
            const reponse = await fetch(`${this.IA_URL}/api/ia/predictions/zones`);
            if (!reponse.ok) throw new Error('Erreur API IA');
            return await reponse.json();
        } catch (erreur) {
             console.warn('[Service IA] Le microservice Python est-il lancé ? Retour de fausses données (Mock).');
             return [
                 { latitude: 3.8480, longitude: 11.5021, risque: 0.85, nom: 'Zone A' },
                 { latitude: 3.8580, longitude: 11.5121, risque: 0.65, nom: 'Zone B' }
             ];
        }
    }

    static async analyserImage(buffer: Buffer, fileName: string, mimeType: string): Promise<any> {
        try {
            const formData = new FormData();
            const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
            formData.append('fichier', blob, fileName);

            const reponse = await fetch(`${this.IA_URL}/api/ia/vision/analyser`, {
                method: 'POST',
                body: formData
            });

            if (!reponse.ok) throw new Error('Erreur API IA Vision');
            return await reponse.json();
        } catch (erreur) {
            console.error('[Service IA] Erreur Vision:', erreur);
            return {
                erreur: "Service de vision par ordinateur indisponible",
                menace_detectee: false
            };
        }
    }
}
