#!/bin/sh

# Iniciar Nginx en background
nginx

# Iniciar backend
cd /app/backend
exec node server.js