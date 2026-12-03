# Etapa 1: Build del frontend
FROM node:22-alpine AS frontend-builder

WORKDIR /app

# Copiar archivos de configuración raíz
COPY package.json turbo.json ./
COPY apps/frontend/package.json ./apps/frontend/

# Instalar dependencias
RUN npm install

# Copiar código fuente del frontend
COPY apps/frontend ./apps/frontend

# Build del frontend
RUN npm run build --workspace=frontend

# Etapa 2: Setup del backend
FROM node:22-alpine AS backend-setup

WORKDIR /app

# Copiar archivos de configuración
COPY apps/backend/package.json ./

# Instalar solo dependencias de producción
RUN npm install --production

# Copiar código del backend
COPY apps/backend/server.js ./

# Etapa 3: Producción con Nginx + Node
FROM node:22-alpine

WORKDIR /app

# Instalar nginx (última versión disponible en los repos de Alpine)
RUN apk update && apk add --no-cache nginx

# Copiar backend desde backend-setup
COPY --from=backend-setup /app /app/backend

# Copiar frontend build
COPY --from=frontend-builder /app/apps/frontend/dist /usr/share/nginx/html

# Copiar configuración de nginx
COPY nginx.conf /etc/nginx/http.d/default.conf

# Script de inicio
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

# Exponer puertos
EXPOSE 80 3000

# Iniciar ambos servicios
ENTRYPOINT ["/docker-entrypoint.sh"]