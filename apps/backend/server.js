// server.js - Servicio backend que funciona 24/7
const express = require('express');
const { MongoClient } = require('mongodb');

const app = express();
const PORT = process.env.PORT || 3000;

// Configuración
const config = {
    qbitUrl: process.env.QBIT_URL || 'http://localhost:8080',
    qbitUser: process.env.QBIT_USER || 'admin',
    qbitPass: process.env.QBIT_PASS || 'adminadmin',
    minSpeed: parseInt(process.env.MIN_SPEED || '1048576'),
    timeThreshold: parseInt(process.env.TIME_THRESHOLD || '60'),
    checkInterval: parseInt(process.env.CHECK_INTERVAL || '10'),
    banTime: parseInt(process.env.BAN_TIME || '0'), // 0 = permanente, >0 = temporal en minutos
    mongoUrl: process.env.MONGO_URL || 'mongodb://localhost:27017',
    mongoDb: process.env.MONGO_DB || 'qbittorrent_monitor',
    includeCategories: process.env.INCLUDE_CATEGORIES
        ? process.env.INCLUDE_CATEGORIES.split(",").filter(Boolean)
        : [],
};

// Cliente MongoDB
let mongoClient = null;
let db = null;

// Conectar a MongoDB
async function connectMongoDB() {
    try {
        mongoClient = new MongoClient(config.mongoUrl);
        await mongoClient.connect();
        db = mongoClient.db(config.mongoDb);
        addLog('✓ Conectado a MongoDB', 'success');
        await db.collection('banned_peers').createIndex({ ip: 1 });
    } catch (error) {
        addLog(`✗ Error conectando a MongoDB: ${error.message}`, 'error');
    }
}

// Estado del monitor
let monitorState = {
    isRunning: false,
    cookie: null,
    slowPeers: new Map(),
    bannedPeers: new Set(),
    bannedPeersTimers: new Map(), // ip -> { timer, unbanAt }
    filteredTorrents: new Set(), // Para evitar spam de logs de torrents filtrados
    stats: {
        activePeers: 0,
        slowPeersCount: 0,
        bannedCount: 0,
        activeTorrents: 0
    },
    logs: []
};

let monitorInterval = null;

// Middleware
app.use(express.json());
app.use(express.static('public'));

// Utilidades
function addLog(message, type = 'info') {
    const log = {
        timestamp: new Date().toISOString(),
        type,
        message
    };
    monitorState.logs.push(log);

    if (monitorState.logs?.length > 100) {
        monitorState.logs.shift();
    }

    console.log(`[${type.toUpperCase()}] ${message}`);
}

function formatSpeed(bytesPerSec) {
    if (bytesPerSec < 1024) return `${bytesPerSec} B/s`;
    if (bytesPerSec < 1048576) return `${(bytesPerSec / 1024).toFixed(2)} KB/s`;
    return `${(bytesPerSec / 1048576).toFixed(2)} MB/s`;
}

// API qBittorrent
async function qbitLogin() {
    try {
        const response = await fetch(`${config.qbitUrl}/api/v2/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `username=${encodeURIComponent(config.qbitUser)}&password=${encodeURIComponent(config.qbitPass)}`
        });

        const cookie = response.headers.get('set-cookie');
        if (cookie) {
            monitorState.cookie = cookie.split(';')[0];
            addLog('✓ Conectado a qBittorrent', 'success');
            return true;
        }

        const text = await response.text();
        if (text === 'Ok.') {
            addLog('✓ Conectado a qBittorrent', 'success');
            return true;
        }

        throw new Error('Autenticación fallida');
    } catch (error) {
        addLog(`✗ Error de conexión: ${error.message}`, 'error');
        return false;
    }
}

async function qbitRequest(endpoint) {
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    if (monitorState.cookie) {
        headers.Cookie = monitorState.cookie;
    }

    const response = await fetch(`${config.qbitUrl}${endpoint}`, { headers });

    // Si recibimos 403, la sesión expiró - reautenticar
    if (response.status === 403) {
        addLog('⚠️ Sesión de qBittorrent expirada, reautenticando...', 'warning');
        const reauthed = await qbitLogin();

        if (reauthed) {
            // Reintentar la petición con la nueva sesión
            headers.Cookie = monitorState.cookie;
            const retryResponse = await fetch(`${config.qbitUrl}${endpoint}`, { headers });
            return await retryResponse.json();
        } else {
            throw new Error('No se pudo reautenticar con qBittorrent');
        }
    }

    return await response.json();
}

async function qbitPost(endpoint, data) {
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    if (monitorState.cookie) {
        headers.Cookie = monitorState.cookie;
    }

    const response = await fetch(`${config.qbitUrl}${endpoint}`, {
        method: 'POST',
        headers,
        body: data
    });

    // Si recibimos 403, la sesión expiró - reautenticar
    if (response.status === 403) {
        addLog('⚠️ Sesión de qBittorrent expirada, reautenticando...', 'warning');
        const reauthed = await qbitLogin();

        if (reauthed) {
            // Reintentar la petición con la nueva sesión
            headers.Cookie = monitorState.cookie;
            const retryResponse = await fetch(`${config.qbitUrl}${endpoint}`, {
                method: 'POST',
                headers,
                body: data
            });
            return retryResponse.ok;
        } else {
            throw new Error('No se pudo reautenticar con qBittorrent');
        }
    }

    return response.ok;
}

async function getTorrents() {
    return await qbitRequest('/api/v2/torrents/info');
}

async function getTorrentProperties(hash) {
    return await qbitRequest(`/api/v2/torrents/properties?hash=${hash}`);
}

async function getTorrentTrackers(hash) {
    return await qbitRequest(`/api/v2/torrents/trackers?hash=${hash}`);
}

async function getPeers(hash) {
    const data = await qbitRequest(`/api/v2/sync/torrentPeers?hash=${hash}`);
    return data.peers || {};
}

// Extraer nombre del tracker de la URL o info del torrent
function extractTrackerName(trackers) {
    if (!trackers || trackers.length === 0) {
        return 'Trackerless';
    }

    // Buscar el tracker principal con estado Working
    const workingTracker = trackers.find(t =>
        t.status === 2 && // Status 2 = Working
        t.url &&
        !t.url.includes('dht://') &&
        !t.url.includes('** [') // Excluir trackers especiales como "** [DHT]"
    );

    // Si no hay tracker working, buscar cualquier tracker válido
    const mainTracker = workingTracker || trackers.find(t =>
        t.url &&
        !t.url.includes('dht://') &&
        !t.url.includes('** [')
    );

    if (!mainTracker) {
        // Verificar si tiene DHT/PeX
        const hasDHT = trackers.some(t => t.url && (t.url.includes('dht://') || t.url.includes('** [DHT]')));
        const hasPeX = trackers.some(t => t.url && t.url.includes('** [PeX]'));

        if (hasDHT || hasPeX) {
            return 'DHT/PeX';
        }

        return 'Trackerless';
    }

    // Extraer dominio del tracker
    try {
        const url = mainTracker.url;

        // Parsear URL
        let hostname;
        if (url.startsWith('http://') || url.startsWith('https://')) {
            const urlObj = new URL(url);
            hostname = urlObj.hostname;
        } else if (url.startsWith('udp://')) {
            // Manejar URLs UDP
            hostname = url.replace('udp://', '').split(':')[0].split('/')[0];
        } else {
            hostname = url;
        }

        // Mapeo de trackers conocidos (privados y públicos)
        const trackerMap = {
            'parabelumhd': 'ParaBellumHD',
            'hdzero': 'HDZero',
            'blutopia': 'Blutopia',
            'torrentleech': 'TorrentLeech',
            'passthepopcorn': 'PassThePopcorn',
            'broadcasthe': 'BroadcasTheNet',
            'redacted': 'Redacted',
            'orpheus': 'Orpheus',
            'nebulance': 'Nebulance',
            'alpharatio': 'AlphaRatio',
            'tracker.opentrackr.org': 'OpenTrackr',
            'open.stealth.si': 'Stealth',
            'tracker.openbittorrent.com': 'OpenBitTorrent',
            'tracker.coppersurfer.tk': 'CopperSurfer',
            'exodus.desync.com': 'Exodus',
            '9.rarbg.to': 'RARBG',
            'tracker.leechers-paradise.org': 'Leechers Paradise'
        };

        // Buscar coincidencia en el hostname
        const lowerHostname = hostname.toLowerCase();
        for (const [key, name] of Object.entries(trackerMap)) {
            if (lowerHostname.includes(key)) {
                return name;
            }
        }

        // Si no hay coincidencia, devolver el dominio limpio
        return hostname.replace('www.', '').replace('tracker.', '').split(':')[0];
    } catch (error) {
        addLog(`Error parseando tracker URL: ${error.message}`, 'error');
        return 'Unknown Tracker';
    }
}

async function getBannedIPsList(ip, action) {
    try {
        const prefs = await qbitRequest('/api/v2/app/preferences');
        let bannedIPs = prefs.banned_IPs || '';

        let ipList = bannedIPs.split('\n').filter(line => line.trim() !== '');

        if (action === 'add') {
            if (!ipList.includes(ip)) {
                ipList.push(ip);
            }
        } else if (action === 'remove') {
            ipList = ipList.filter(bannedIP => bannedIP !== ip);
        }

        return ipList.join('\n');
    } catch (error) {
        addLog(`Error obteniendo lista de IPs baneadas: ${error.message}`, 'error');
        return '';
    }
}

async function banPeer(ip) {
    return await qbitPost('/api/v2/app/setPreferences',
        `json=${encodeURIComponent(JSON.stringify({
            banned_IPs: await getBannedIPsList(ip, 'add')
        }))}`
    );
}

async function unbanPeer(ip) {
    return await qbitPost('/api/v2/app/setPreferences',
        `json=${encodeURIComponent(JSON.stringify({
            banned_IPs: await getBannedIPsList(ip, 'remove')
        }))}`
    );
}

// MongoDB functions
async function saveBannedPeerData(ip, peerData, trackerName) {
    if (!db) return;

    try {
        const banTimeMinutes = config.banTime;
        const unbanAt = banTimeMinutes > 0
            ? new Date(Date.now() + banTimeMinutes * 60 * 1000)
            : null;

        const document = {
            ip,
            torrent: peerData.torrent,
            tracker: trackerName,
            firstSeen: new Date(peerData.firstSeen * 1000),
            bannedAt: new Date(),
            unbanAt,
            banDuration: banTimeMinutes > 0 ? banTimeMinutes : 'Permanente',
            duration: Date.now() / 1000 - peerData.firstSeen,
            speedHistory: peerData.speedHistory,
            averageSpeed: peerData.speedHistory.reduce((sum, entry) => sum + entry.speed, 0) / peerData.speedHistory.length,
            minSpeed: Math.min(...peerData.speedHistory.map(e => e.speed)),
            maxSpeed: Math.max(...peerData.speedHistory.map(e => e.speed))
        };

        await db.collection('banned_peers').insertOne(document);
        addLog(`💾 Datos de ${ip} guardados en MongoDB`, 'info');
    } catch (error) {
        addLog(`✗ Error guardando datos en MongoDB: ${error.message}`, 'error');
    }
}

async function getBannedPeerData(ip) {
    if (!db) return null;

    try {
        return await db.collection('banned_peers').findOne({ ip }, { sort: { bannedAt: -1 } });
    } catch (error) {
        addLog(`✗ Error obteniendo datos de MongoDB: ${error.message}`, 'error');
        return null;
    }
}

// Programar desbaneo automático
function scheduleUnban(ip) {
    const banTimeMinutes = config.banTime;

    if (banTimeMinutes <= 0) {
        // Baneo permanente
        return;
    }

    const unbanAt = Date.now() + (banTimeMinutes * 60 * 1000);

    const timer = setTimeout(async () => {
        addLog(`⏰ Tiempo de baneo expirado para ${ip}, desbaneando...`, 'info');

        const success = await unbanPeer(ip);
        if (success) {
            monitorState.bannedPeers.delete(ip);
            monitorState.bannedPeersTimers.delete(ip);
            await deleteBannedPeerData(ip);
            addLog(`✓ ${ip} ha sido desbaneado automáticamente`, 'success');
        } else {
            addLog(`✗ Error al desbanear automáticamente ${ip}`, 'error');
        }
    }, banTimeMinutes * 60 * 1000);

    monitorState.bannedPeersTimers.set(ip, { timer, unbanAt });
    addLog(`⏲️  ${ip} será desbaneado en ${banTimeMinutes} minutos`, 'info');
}

// Cancelar timer de desbaneo
function cancelUnbanTimer(ip) {
    const timerData = monitorState.bannedPeersTimers.get(ip);
    if (timerData) {
        clearTimeout(timerData.timer);
        monitorState.bannedPeersTimers.delete(ip);
    }
}

async function deleteBannedPeerData(ip) {
    if (!db) return;

    try {
        await db.collection('banned_peers').deleteMany({ ip });
        addLog(`🗑️  Datos de ${ip} eliminados de MongoDB`, 'info');
    } catch (error) {
        addLog(`✗ Error eliminando datos de MongoDB: ${error.message}`, 'error');
    }
}

// Verificar si un torrent debe ser monitoreado según las categorías
function shouldMonitorTorrent(torrent) {
    const category = (torrent.category || '').toLowerCase();
    const torrentName = torrent.name;

    // Si INCLUDE_CATEGORIES está configurado (whitelist)
    if (config.includeCategories?.length > 0) {
        // Solo monitorear si está en la whitelist
        const isIncluded = config.includeCategories.includes(category);
        if (!isIncluded) {
            // Log solo la primera vez que se detecta (evitar spam)
            if (!monitorState.filteredTorrents) {
                monitorState.filteredTorrents = new Set();
            }
            if (!monitorState.filteredTorrents.has(torrent.hash)) {
                monitorState.filteredTorrents.add(torrent.hash);
                addLog(`⊘ Ignorando torrent "${torrentName}" (categoría: "${category || 'sin categoría'}" no está en whitelist)`, 'info');
            }
            return false;
        }
    }

    // Si no hay categorías configuradas o pasó los filtros, monitorear todo
    return true;
}

// Lógica de monitoreo
async function monitorPeers() {
    try {
        const torrents = await getTorrents();
        const activePeers = new Set();
        const currentTime = Date.now() / 1000;

        const activeTorrentsCount = torrents.filter(t =>
            t.state === 'uploading' || t.state === 'downloading'
        ).length;

        monitorState.stats.activeTorrents = activeTorrentsCount;

        for (const torrent of torrents) {
            if (torrent.state !== 'uploading' && torrent.state !== 'downloading') {
                continue;
            }

            // Verificar si el torrent debe ser monitoreado según categorías
            if (!shouldMonitorTorrent(torrent)) {
                continue;
            }

            const peers = await getPeers(torrent.hash);

            for (const [key, peer] of Object.entries(peers)) {
                const upSpeed = peer.up_speed || 0;
                const ip = peer.ip;

                if (!ip || monitorState.bannedPeers.has(ip)) continue;

                if (upSpeed > 0) {
                    activePeers.add(ip);
                }

                if (upSpeed > 0 && upSpeed < config.minSpeed) {
                    if (!monitorState.slowPeers.has(ip)) {
                        monitorState.slowPeers.set(ip, {
                            firstSeen: currentTime,
                            speed: upSpeed,
                            torrent: torrent.name,
                            speedHistory: [{
                                timestamp: Date.now(),
                                speed: upSpeed
                            }]
                        });
                        addLog(`⚠️  Peer lento detectado: ${ip} (${formatSpeed(upSpeed)})`, 'warning');
                    } else {
                        const peerData = monitorState.slowPeers.get(ip);
                        peerData.speed = upSpeed;

                        peerData.speedHistory.push({
                            timestamp: Date.now(),
                            speed: upSpeed
                        });

                        const elapsed = currentTime - peerData.firstSeen;

                        if (elapsed >= config.timeThreshold) {
                            addLog(`🚫 Baneando ${ip} - Velocidad: ${formatSpeed(upSpeed)} durante ${elapsed.toFixed(0)}s`, 'warning');

                            // Obtener información del tracker
                            const trackers = await getTorrentTrackers(torrent.hash);
                            const trackerName = extractTrackerName(trackers);

                            if (await banPeer(ip)) {
                                monitorState.bannedPeers.add(ip);

                                // Guardar datos en MongoDB con tracker
                                await saveBannedPeerData(ip, peerData, trackerName);

                                // Programar desbaneo automático si está configurado
                                scheduleUnban(ip);

                                monitorState.slowPeers.delete(ip);

                                const banMsg = config.banTime > 0
                                    ? `y será desbaneado en ${config.banTime} minutos`
                                    : 'permanentemente';
                                addLog(`✓ ${ip} ha sido baneado ${banMsg}`, 'success');
                            } else {
                                addLog(`✗ Error al banear ${ip}`, 'error');
                            }
                        }
                    }
                } else if (monitorState.slowPeers.has(ip)) {
                    addLog(`✓ ${ip} mejoró su velocidad, descartando datos`, 'info');
                    monitorState.slowPeers.delete(ip);
                }
            }
        }

        for (const [ip] of monitorState.slowPeers) {
            if (!activePeers.has(ip)) {
                addLog(`✓ ${ip} desconectado, descartando datos`, 'info');
                monitorState.slowPeers.delete(ip);
            }
        }

        monitorState.stats.activePeers = activePeers.size;
        monitorState.stats.slowPeersCount = monitorState.slowPeers.size;
        monitorState.stats.bannedCount = monitorState.bannedPeers.size;

    } catch (error) {
        addLog(`❌ Error en monitoreo: ${error.message}`, 'error');
    }
}

// API REST Endpoints
app.get('/api/status', (req, res) => {
    res.json({
        isRunning: monitorState.isRunning,
        stats: monitorState.stats,
        config: {
            qbitUrl: config.qbitUrl,
            minSpeed: config.minSpeed,
            timeThreshold: config.timeThreshold,
            checkInterval: config.checkInterval,
            includeCategories: config.includeCategories,
        }
    });
});

app.get('/api/logs', (req, res) => {
    res.json(monitorState.logs);
});

app.get('/api/peers', (req, res) => {
    res.json({
        slow: Array.from(monitorState.slowPeers.entries()).map(([ip, data]) => ({
            ip,
            ...data,
            elapsed: Date.now() / 1000 - data.firstSeen
        })),
        banned: Array.from(monitorState.bannedPeers).map(ip => {
            const timerData = monitorState.bannedPeersTimers.get(ip);
            return {
                ip,
                unbanAt: timerData ? timerData.unbanAt : null
            };
        })
    });
});

app.post('/api/start', async (req, res) => {
    if (monitorState.isRunning) {
        return res.json({ success: false, message: 'Monitor ya está en ejecución' });
    }

    const connected = await qbitLogin();
    if (!connected) {
        return res.json({ success: false, message: 'No se pudo conectar a qBittorrent' });
    }

    monitorState.isRunning = true;
    addLog('🚀 Monitor iniciado', 'success');

    // Iniciar monitoreo
    monitorInterval = setInterval(monitorPeers, config.checkInterval * 1000);
    monitorPeers();

    res.json({ success: true, message: 'Monitor iniciado' });
});

app.post('/api/stop', (req, res) => {
    if (!monitorState.isRunning) {
        return res.json({ success: false, message: 'Monitor no está en ejecución' });
    }

    monitorState.isRunning = false;
    clearInterval(monitorInterval);
    addLog('⏹️  Monitor detenido', 'info');

    res.json({ success: true, message: 'Monitor detenido' });
});

app.post('/api/config', (req, res) => {
    const { qbitUrl, qbitUser, qbitPass, minSpeed, timeThreshold, checkInterval } = req.body;

    if (qbitUrl) config.qbitUrl = qbitUrl;
    if (qbitUser) config.qbitUser = qbitUser;
    if (qbitPass) config.qbitPass = qbitPass;
    if (minSpeed) config.minSpeed = parseInt(minSpeed);
    if (timeThreshold) config.timeThreshold = parseInt(timeThreshold);
    if (checkInterval) config.checkInterval = parseInt(checkInterval);

    addLog('⚙️  Configuración actualizada', 'info');
    res.json({ success: true, message: 'Configuración actualizada' });
});

app.post('/api/unban', async (req, res) => {
    try {
        const { ip } = req.body;

        if (!ip) {
            return res.json({ success: false, message: 'IP no proporcionada' });
        }

        const success = await unbanPeer(ip);

        if (success) {
            monitorState.bannedPeers.delete(ip);

            // Cancelar timer de desbaneo automático
            cancelUnbanTimer(ip);

            // AQUÍ se usa deleteBannedPeerData
            await deleteBannedPeerData(ip);

            addLog(`✓ ${ip} ha sido desbaneado y datos eliminados`, 'success');
            res.json({ success: true, message: 'Peer desbaneado exitosamente' });
        } else {
            addLog(`✗ Error al desbanear ${ip}`, 'error');
            res.json({ success: false, message: 'Error al desbanear peer' });
        }
    } catch (error) {
        addLog(`✗ Error al desbanear: ${error.message}`, 'error');
        res.json({ success: false, message: error.message });
    }
});

app.get('/api/peer-info/:ip', async (req, res) => {
    try {
        const { ip } = req.params;
        // AQUÍ se usa getBannedPeerData
        const data = await getBannedPeerData(ip);

        if (data) {
            res.json({ success: true, data });
        } else {
            res.json({ success: false, message: 'No se encontraron datos para este peer' });
        }
    } catch (error) {
        res.json({ success: false, message: error.message });
    }
});

// Iniciar servidor
app.listen(PORT, async () => {
    console.log(`
╔═══════════════════════════════════════════════════════════╗
║  🔒 U.S.I.B - U Scratch I Ban                             ║
╚═══════════════════════════════════════════════════════════╝
    `);
    addLog('Servidor iniciado', 'info');

    await connectMongoDB();

    if (process.env.AUTO_START === 'true') {
        setTimeout(async () => {
            const connected = await qbitLogin();
            if (connected) {
                monitorState.isRunning = true;
                monitorInterval = setInterval(monitorPeers, config.checkInterval * 1000);
                monitorPeers();
                addLog('🚀 Monitor auto-iniciado', 'success');
            }
        }, 2000);
    }
});

// Manejo de cierre
process.on('SIGINT', async () => {
    console.log('\n\n👋 Cerrando monitor...');
    if (monitorInterval) clearInterval(monitorInterval);

    // Cancelar todos los timers de desbaneo
    for (const [ip, timerData] of monitorState.bannedPeersTimers) {
        clearTimeout(timerData.timer);
    }

    if (mongoClient) await mongoClient.close();
    process.exit(0);
});