from fastapi import FastAPI, UploadFile, File
from pydantic import BaseModel
import logging
import io
import cv2
import numpy as np

# Variables globales pour le lazy loading
MODELE_CHARGE = False
classifieur = None
MODELE_VISION_CHARGE = False
modele_vision = None

def charger_nlp():
    global classifieur, MODELE_CHARGE
    if classifieur is None:
        try:
            print("[INFO] Chargement du modele NLP (peut prendre quelques minutes)...")
            from transformers import pipeline
            classifieur = pipeline("zero-shot-classification", model="joeddav/xlm-roberta-large-xnli")
            MODELE_CHARGE = True
            print("[INFO] Modele NLP charge avec succes !")
        except Exception as e:
            print(f"Erreur NLP: {e}")
            MODELE_CHARGE = False
    return classifieur

def charger_vision():
    global modele_vision, MODELE_VISION_CHARGE
    if modele_vision is None:
        try:
            print("[INFO] Chargement du modele YOLOv8s...")
            from ultralytics import YOLO
            modele_vision = YOLO('yolov8s.pt')
            MODELE_VISION_CHARGE = True
            print("[INFO] Modele YOLOv8s charge avec succes !")
        except Exception as e:
            print(f"Erreur YOLO: {e}")
            MODELE_VISION_CHARGE = False
    return modele_vision



app = FastAPI(title="SecuriCam AI Microservice", description="Services IA pour SecuriCam (NLP, Vision, Prédictions)")

class RequeteNLP(BaseModel):
    texte: str

@app.get("/")
def lire_racine():
    return {
        "message": "Microservice IA SecuriCam", 
        "nlp_charge": MODELE_CHARGE,
        "vision_charge": MODELE_VISION_CHARGE
    }

@app.post("/api/ia/nlp/analyser")
def analyser_nlp(requete: RequeteNLP):
    texte = requete.texte
    
    classifieur = charger_nlp()
    if not MODELE_CHARGE or classifieur is None:
        # Fallback si l'IA n'est pas installée
        return {"gravite": "faible", "entites": [], "categorie_suggeree": "inconnu", "erreur": "Modèle non chargé"}
        
    try:
        # Les catégories possibles pour notre application SecuriCam
        categories_cibles = ["agression", "vol", "cambriolage", "incendie", "accident de la route", "suspicion", "urgence médicale"]
        
        # Inférence de l'IA (Classification Zero-Shot multi-lingue très performante en français)
        resultat = classifieur(texte, categories_cibles)
        
        # La catégorie ayant le score le plus élevé
        meilleure_categorie = resultat['labels'][0]
        score = resultat['scores'][0]
        
        gravite = "elevee" if meilleure_categorie in ["agression", "incendie", "urgence médicale"] else "moderee"
        
        return {
            "gravite": gravite,
            "categorie_suggeree": meilleure_categorie,
            "confiance": round(score * 100, 2),
            "entites": [] # (Le NER nécessiterait un second pipeline spécifique)
        }
    except Exception as e:
        return {"erreur": str(e)}

@app.get("/api/ia/predictions/zones")
def predire_zones():
    # TODO: Intégrer Random Forest + Clustering spatio-temporel
    # Ceci est un stub (mock) retournant des zones à risque prédites
    return [
        {"latitude": 3.8480, "longitude": 11.5021, "risque": 0.85, "nom": "Zone A (Risque élevé)"},
        {"latitude": 3.8580, "longitude": 11.5121, "risque": 0.65, "nom": "Zone B (Risque modéré)"}
    ]

# TODO: Ajouter la route pour l'analyse vidéo temps réel (YOLO v8)
@app.post("/api/ia/vision/analyser")
async def analyser_vision(fichier: UploadFile = File(...)):
    if getattr(fichier, "filename", None) is None:
        return {"erreur": "Aucun fichier envoyé"}
        
    modele_vision = charger_vision()
    if not MODELE_VISION_CHARGE or modele_vision is None:
        return {
            "menace_detectee": False,
            "gravite": "faible",
            "objets": ["personne", "voiture"],  # Mock
            "mode": "dégradé (YOLOv8 non disponible)"
        }
        
    try:
        contenu_image = await fichier.read()
        nparr = np.frombuffer(contenu_image, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        # Inférence YOLOv8 avec un seuil de confiance plus bas (15%) pour être plus sensible
        resultats = modele_vision(img, conf=0.15)
        
        objets_detectes = []
        score_max = 0.0
        
        for r in resultats:
            boxes = r.boxes
            for box in boxes:
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                nom_classe = modele_vision.names[cls_id]
                
                objets_detectes.append({
                    "classe": nom_classe,
                    "confiance": round(conf * 100, 2)
                })
                
                if conf > score_max:
                    score_max = conf
                    
        print(f"[IA VISION] Objets detectes : {objets_detectes}")
        
        # Déterminer la gravité en fonction des objets
        classes_menacantes = ['knife', 'gun', 'fire', 'person', 'scissors']
        objets_critiques = [obj for obj in objets_detectes if obj['classe'] in classes_menacantes]
        
        gravite = "faible"
        if len(objets_critiques) > 0:
            if any(obj['classe'] in ['knife', 'gun', 'scissors'] for obj in objets_critiques):
                gravite = "elevee"
            elif any(obj['classe'] == 'person' for obj in objets_critiques):
                gravite = "moderee" # Par exemple, une personne détectée hors heures (logique à affiner)
                
        return {
            "menace_detectee": len(objets_critiques) > 0,
            "gravite": gravite,
            "nombre_objets": len(objets_detectes),
            "details_objets": objets_detectes
        }
    except Exception as e:
        print(f"Erreur d'analyse vision: {e}")
        return {"erreur": str(e)}

if __name__ == "__main__":
    import uvicorn
    # uvicorn app:app --reload --port 8000
    uvicorn.run(app, host="0.0.0.0", port=8000)
