import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { FaTimes, FaClock, FaTachometerAlt, FaChartLine, FaServer } from 'react-icons/fa'

const formatSpeed = (bytesPerSec) => {
  if (bytesPerSec < 1024) return `${bytesPerSec} B/s`
  if (bytesPerSec < 1048576) return `${(bytesPerSec / 1024).toFixed(2)} KB/s`
  return `${(bytesPerSec / 1048576).toFixed(2)} MB/s`
}

const formatSpeedMBs = (bytesPerSec) => {
  return (bytesPerSec / 1048576).toFixed(3)
}

const formatTime = (timestamp) => {
  const date = new Date(timestamp)
  return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

const formatDuration = (seconds) => {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}m ${secs}s`
}

const PeerInfoModal = ({ ip, data, onClose }) => {
  if (!data) return null

  // Preparar datos para el gráfico
  const chartData = data.speedHistory.map((entry, index) => ({
    name: formatTime(entry.timestamp),
    velocidad: parseFloat(formatSpeedMBs(entry.speed)),
    index
  }))

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <FaChartLine /> Información del Peer Baneado
          </h2>
          <button className="modal-close" onClick={onClose}>
            <FaTimes />
          </button>
        </div>

        <div className="modal-body">
          <div className="peer-stats">
            <div className="peer-stat-item">
              <div className="peer-stat-label">IP Address</div>
              <div className="peer-stat-value">{ip}</div>
            </div>
            <div className="peer-stat-item">
              <div className="peer-stat-label">Torrent</div>
              <div className="peer-stat-value">{data.torrent}</div>
            </div>
            <div className="peer-stat-item">
              <div className="peer-stat-label">
                <FaServer /> Tracker
              </div>
              <div className="peer-stat-value">{data.tracker || 'Unknown'}</div>
            </div>
            <div className="peer-stat-item">
              <div className="peer-stat-label">
                <FaClock /> Duración
              </div>
              <div className="peer-stat-value">{formatDuration(data.duration)}</div>
            </div>
            <div className="peer-stat-item">
              <div className="peer-stat-label">
                <FaTachometerAlt /> Velocidad Promedio
              </div>
              <div className="peer-stat-value">{formatSpeed(data.averageSpeed)}</div>
            </div>
            <div className="peer-stat-item">
              <div className="peer-stat-label">Velocidad Mínima</div>
              <div className="peer-stat-value">{formatSpeed(data.minSpeed)}</div>
            </div>
            <div className="peer-stat-item">
              <div className="peer-stat-label">Velocidad Máxima</div>
              <div className="peer-stat-value">{formatSpeed(data.maxSpeed)}</div>
            </div>
            <div className="peer-stat-item">
              <div className="peer-stat-label">Fecha de Baneo</div>
              <div className="peer-stat-value">
                {new Date(data.bannedAt).toLocaleString('es-ES')}
              </div>
            </div>
            <div className="peer-stat-item">
              <div className="peer-stat-label">Duración del Baneo</div>
              <div className="peer-stat-value">
                {typeof data.banDuration === 'number' 
                  ? `${data.banDuration} minutos` 
                  : data.banDuration}
              </div>
            </div>
            {data.unbanAt && (
              <div className="peer-stat-item">
                <div className="peer-stat-label">Desbaneo Automático</div>
                <div className="peer-stat-value">
                  {new Date(data.unbanAt).toLocaleString('es-ES')}
                </div>
              </div>
            )}
            <div className="peer-stat-item">
              <div className="peer-stat-label">Muestras Recolectadas</div>
              <div className="peer-stat-value">{data.speedHistory.length}</div>
            </div>
          </div>

          <div className="chart-container">
            <h3>Historial de Velocidades</h3>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(101, 163, 255, 0.1)" />
                <XAxis 
                  dataKey="name" 
                  stroke="#a8b2d1"
                  tick={{ fill: '#a8b2d1', fontSize: 11 }}
                  interval="preserveStartEnd"
                />
                <YAxis 
                  stroke="#a8b2d1"
                  tick={{ fill: '#a8b2d1' }}
                  label={{ value: 'MB/s', angle: -90, position: 'insideLeft', fill: '#a8b2d1' }}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#0f3460', 
                    border: '1px solid rgba(101, 163, 255, 0.3)',
                    borderRadius: '8px',
                    color: '#a8b2d1'
                  }}
                  labelStyle={{ color: '#e94560' }}
                  formatter={(value) => [`${value} MB/s`, 'Velocidad']}
                />
                <Legend 
                  wrapperStyle={{ color: '#a8b2d1' }}
                  iconType="line"
                />
                <Line 
                  type="monotone" 
                  dataKey="velocidad" 
                  stroke="#e94560" 
                  strokeWidth={2}
                  dot={{ fill: '#e94560', r: 3 }}
                  activeDot={{ r: 5, fill: '#ff6b8a' }}
                  name="Velocidad de Descarga"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}

export default PeerInfoModal