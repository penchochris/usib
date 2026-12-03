# U.S.I.B - U Scratch I Ban

Monitor de peers lentos para qBittorrent con interfaz React moderna y backend Node.js.

## 📁 Estructura del proyecto

```
usib/
├── apps/
│   ├── backend/                    # Backend Node.js + Express + MongoDB
│   │   ├── server.js              # Servidor principal con lógica de monitoreo
│   │   ├── package.json           # Dependencias del backend
│   │   ├── .env                   # Variables de entorno (crear desde .env.example)
│   │   └── .env.example           # Plantilla de configuración
│   │
│   └── frontend/                   # Frontend React + Vite
│       ├── src/
│       │   ├── components/
│       │   │   ├── Header.jsx            # Componente del header
│       │   │   ├── Controls.jsx          # Botones de control
│       │   │   ├── Stats.jsx             # Cards de estadísticas
│       │   │   ├── PeerTables.jsx        # Tablas de peers
│       │   │   ├── PeerInfoModal.jsx     # Modal con gráficos
│       │   │   └── LogPanel.jsx          # Panel de logs
│       │   ├── store/
│       │   │   ├── store.js              # Configuración Redux store
│       │   │   └── monitorApi.js         # RTK Query API endpoints
│       │   ├── styles/
│       │   │   ├── index.css             # Estilos globales
│       │   │   └── App.css               # Estilos de la app
│       │   ├── App.jsx                   # Componente principal
│       │   └── main.jsx                  # Entry point de React
│       ├── index.html                    # HTML principal
│       ├── package.json                  # Dependencias del frontend
│       ├── vite.config.js               # Configuración de Vite
│       └── .gitignore                   # Ignorar archivos frontend
│
├── package.json                    # Root package.json con workspaces
├── turbo.json                     # Configuración de Turborepo
├── Dockerfile                     # Multi-stage build (frontend + backend)
├── docker-compose.yml             # Orquestación de servicios
├── docker-entrypoint.sh          # Script de inicio para Docker
├── nginx.conf                     # Configuración de Nginx
├── .dockerignore                  # Archivos a ignorar en Docker build
├── .gitignore                     # Archivos a ignorar en Git
└── README.md                      # Este archivo
```

## 🚀 Inicio rápido

### Desarrollo local

```bash
# 1. Clonar el repositorio
git clone <repo-url>
cd usib

# 2. Instalar dependencias (root + workspaces)
npm install

# 3. Configurar variables de entorno
cp apps/backend/.env.example apps/backend/.env
# Editar apps/backend/.env con tu configuración

# 4. Iniciar MongoDB (opcional, si no usas Docker)
# Asegúrate de tener MongoDB corriendo en localhost:27017

# 5. Desarrollo (ambos proyectos simultáneamente)
npm run dev

# Backend: http://localhost:3000
# Frontend: http://localhost:5173
```

### Con Docker (Recomendado)

```bash
# Build y arranque de todos los servicios
docker-compose up -d --build

# Ver logs
docker-compose logs -f

# Ver logs de un servicio específico
docker-compose logs -f app
docker-compose logs -f mongodb

# Detener todos los servicios
docker-compose down

# Detener y eliminar volúmenes
docker-compose down -v
```

**Acceso:**
- **Frontend**: http://localhost
- **Backend API**: http://localhost:3000
- **MongoDB**: localhost:27017

## 📦 Scripts disponibles

### Root (Turborepo)
```bash
npm run dev          # Desarrollo de ambos proyectos
npm run build        # Build de ambos proyectos
npm run start        # Producción de ambos proyectos
npm run lint         # Lint de ambos proyectos
npm run clean        # Limpiar node_modules de todo
```

### Backend (apps/backend)
```bash
npm run dev --workspace=backend       # Desarrollo con hot-reload
npm run start --workspace=backend     # Producción
npm run clean --workspace=backend     # Limpiar node_modules
```

### Frontend (apps/frontend)
```bash
npm run dev --workspace=frontend      # Vite dev server
npm run build --workspace=frontend    # Build de producción
npm run preview --workspace=frontend  # Preview del build
npm run clean --workspace=frontend    # Limpiar node_modules y dist
```

## ⚙️ Configuración

### Variables de entorno (apps/backend/.env)

```env
# qBittorrent
QBIT_URL=http://localhost:8080        # URL de qBittorrent Web UI
QBIT_USER=admin                       # Usuario de qBittorrent
QBIT_PASS=adminadmin                  # Contraseña de qBittorrent

# Monitor
MIN_SPEED=1048576                     # Velocidad mínima (1 MB/s en bytes)
TIME_THRESHOLD=60                     # Tiempo en segundos antes de banear
CHECK_INTERVAL=10                     # Intervalo de verificación en segundos
BAN_TIME=0                           # Tiempo de baneo en minutos (0 = permanente)

# MongoDB
MONGO_URL=mongodb://localhost:27017   # URL de MongoDB
MONGO_DB=qbittorrent_monitor         # Nombre de la base de datos

# Server
PORT=3000                            # Puerto del backend
AUTO_START=true                      # Auto-iniciar monitor al arrancar
TZ=Europe/Madrid                     # Zona horaria
```

### BAN_TIME - Ejemplos de uso

```env
BAN_TIME=0        # Baneo permanente (default)
BAN_TIME=30       # Baneo temporal de 30 minutos
BAN_TIME=60       # Baneo temporal de 1 hora
BAN_TIME=1440     # Baneo temporal de 24 horas
```

## 🐳 Docker

### Arquitectura de contenedores

```
┌─────────────────────────────────────┐
│  Frontend (Nginx) :80               │
│  Backend (Node.js) :3000            │
│  ├─ Express API                     │
│  ├─ Monitor Service                 │
│  └─ MongoDB Client                  │
└─────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────┐
│  MongoDB :27017                     │
│  └─ qbittorrent_monitor DB          │
└─────────────────────────────────────┘
```

### Build manual

```bash
# Build de la imagen
docker build -t qbit-monitor .

# Run del contenedor
docker run -d \
  -p 80:80 \
  -p 3000:3000 \
  -e QBIT_URL=http://host.docker.internal:8080 \
  -e QBIT_USER=admin \
  -e QBIT_PASS=adminadmin \
  --name qbit-monitor \
  qbit-monitor
```

### Con Docker Compose (Recomendado)

```bash
# Iniciar todos los servicios
docker-compose up -d

# Reconstruir después de cambios
docker-compose up -d --build

# Ver estado de servicios
docker-compose ps

# Acceder a logs
docker-compose logs -f app

# Detener servicios
docker-compose down

# Limpiar todo (incluye volúmenes)
docker-compose down -v
docker system prune -a
```

## 🛠️ Tecnologías

### Backend
- **Node.js** v20 - Runtime
- **Express** v4.18 - Framework web
- **MongoDB** v6.3 - Base de datos
- **node-fetch** v2.7 - Cliente HTTP

### Frontend
- **React** v18.3 - UI Library
- **Vite** v5.2 - Build tool
- **Redux Toolkit** v2.0 - State management
- **RTK Query** - Data fetching
- **Recharts** v2.10 - Gráficos
- **React Icons** v5.0 - Iconos

### DevOps
- **Turborepo** v1.11 - Monorepo build system
- **Docker** - Containerización
- **Nginx** - Servidor web estático
- **MongoDB** v7 - Base de datos NoSQL

## 📊 Características

### Monitor
- ✅ Detección automática de peers lentos
- ✅ Recolección de historial de velocidades
- ✅ Baneo automático en qBittorrent
- ✅ Baneo temporal o permanente
- ✅ Desbaneo automático programado
- ✅ Detección de tracker del torrent
- ✅ Almacenamiento en MongoDB

### Dashboard
- ✅ Interfaz moderna con dark theme
- ✅ Estadísticas en tiempo real
- ✅ Gráficos de velocidades
- ✅ Polling automático cada 5s
- ✅ Modal con información detallada
- ✅ Countdown de desbaneo
- ✅ Logs en tiempo real

### API REST
- `GET /api/status` - Estado del monitor
- `GET /api/peers` - Peers activos y baneados
- `GET /api/logs` - Logs de actividad
- `GET /api/peer-info/:ip` - Información de peer baneado
- `POST /api/start` - Iniciar monitor
- `POST /api/stop` - Detener monitor
- `POST /api/unban` - Desbanear peer
- `POST /api/config` - Actualizar configuración

## 🔧 Desarrollo

### Estructura de comandos Turbo

Turborepo ejecuta tareas en paralelo y cachea resultados:

```bash
# Ejecutar dev en ambos proyectos
turbo run dev

# Ejecutar build solo del frontend
turbo run build --filter=frontend

# Limpiar cache de Turbo
rm -rf .turbo
```

### Hot Reload

- **Backend**: Nodemon detecta cambios automáticamente
- **Frontend**: Vite HMR (Hot Module Replacement)

### Añadir dependencias

```bash
# Backend
npm install <package> --workspace=backend

# Frontend
npm install <package> --workspace=frontend

# Root (solo devDependencies)
npm install -D <package>
```

## 🚨 Troubleshooting

### El monitor no detecta peers

1. Verifica que qBittorrent Web UI esté habilitado
2. Comprueba las credenciales en `.env`
3. Asegúrate de que hay torrents activos uploading

### Error de conexión a MongoDB

```bash
# Verificar que MongoDB está corriendo
docker-compose ps mongodb

# Ver logs de MongoDB
docker-compose logs mongodb

# Reiniciar MongoDB
docker-compose restart mongodb
```

### Frontend no carga

```bash
# Verificar que el backend está corriendo
curl http://localhost:3000/api/status

# Reconstruir frontend
npm run build --workspace=frontend
```

### Cambios no se reflejan

```bash
# Limpiar cache de Turbo
rm -rf .turbo

# Limpiar node_modules
npm run clean

# Reinstalar
npm install

# Rebuild
docker-compose up -d --build
```

## 📝 Notas importantes

- **Polling**: El frontend hace polling cada 5 segundos automáticamente
- **Cache**: Turborepo cachea builds para acelerar el desarrollo
- **Workspaces**: Usa npm workspaces para gestionar dependencias
- **MongoDB**: Los datos persisten en un volumen Docker
- **Nginx**: Sirve el frontend y hace proxy de `/api` al backend
- **Baneo temporal**: Los timers se cancelan al reiniciar el servidor
- **Trackers**: Soporta detección de trackers privados conocidos

## 🤝 Contribuir

1. Fork del repositorio
2. Crear rama feature (`git checkout -b feature/amazing`)
3. Commit cambios (`git commit -m 'Add amazing feature'`)
4. Push a la rama (`git push origin feature/amazing`)
5. Abrir Pull Request

## 📄 Licencia

MIT License - ver archivo LICENSE para más detalles

---

**Desarrollado con ❤️ usando Turborepo + React + Node.js**