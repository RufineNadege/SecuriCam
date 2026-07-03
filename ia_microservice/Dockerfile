FROM python:3.10-slim

WORKDIR /app

# Pas besoin de dépendances système graphiques (libgl) car nous utilisons opencv-python-headless

# Copier les fichiers de dépendances en premier
COPY requirements.txt .

# Installation des dépendances Python
# On utilise --no-cache-dir pour réduire la taille de l'image
RUN pip install --no-cache-dir -r requirements.txt

# Copier tout le code
COPY . .

# Exposer le port de FastAPI
EXPOSE 8000

# Commande de démarrage
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
