FROM node:20-alpine

WORKDIR /app

# Copier uniquement les fichiers de dépendances pour optimiser le cache Docker
COPY package*.json ./

# Installation des dépendances
RUN npm install

# Copier le reste du code backend
COPY . .

# Exposer le port de l'API
EXPOSE 3000

# Lancer en mode dev avec nodemon et ts-node
CMD ["npm", "run", "dev:node"]
