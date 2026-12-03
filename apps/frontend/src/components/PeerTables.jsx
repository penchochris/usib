import { useState, useEffect } from 'react'
import { FaExclamationTriangle, FaBan, FaUndo, FaInfoCircle } from 'react-icons/fa'
import { useLazyGetPeerInfoQuery } from '../store/monitorApi'
import PeerInfoModal from './PeerInfoModal'

const formatSpeed = (bytesPerSec) => {
  if (bytesPerSec < 1024) return `${bytesPerSec} B/s`
  if (bytesPerSec < 1048576) return `${(bytesPerSec / 1024).toFixed(2)} KB/s`
  return `${(bytesPerSec / 1048576).toFixed(2)} MB/s`
}

const formatTime = (seconds) => {
  if (seconds < 60) return `${seconds.toFixed(0)}s`
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}m ${secs}s`
}

const PeerItem = ({ peer, type, config, onUnban }) => {
  const [showModal, setShowModal] = useState(false)
  const [peerData, setPeerData] = useState(null)
  const [getPeerInfo, { isLoading }] = useLazyGetPeerInfoQuery()

  // Obtener IP y datos según el tipo
  const peerIp = type === 'banned' 
    ? (typeof peer === 'string' ? peer : peer.ip)
    : peer.ip
    
  const unbanAt = type === 'banned' && peer.unbanAt ? new Date(peer.unbanAt) : null
  
  // Calcular tiempo restante
  const [timeRemaining, setTimeRemaining] = useState('')
  
  useEffect(() => {
    if (!unbanAt) return
    
    const interval = setInterval(() => {
      const now = new Date()
      const diff = unbanAt - now
      
      if (diff <= 0) {
        setTimeRemaining('Expirando...')
        clearInterval(interval)
      } else {
        const minutes = Math.floor(diff / 60000)
        const seconds = Math.floor((diff % 60000) / 1000)
        setTimeRemaining(`${minutes}m ${seconds}s`)
      }
    }, 1000)
    
    return () => clearInterval(interval)
  }, [unbanAt])

  const handleShowInfo = async () => {
    try {
      const result = await getPeerInfo(peerIp).unwrap()
      if (result.success) {
        setPeerData(result.data)
        setShowModal(true)
      } else {
        alert(result.message || 'No se encontraron datos para este peer')
      }
    } catch (error) {
      alert('Error al obtener información del peer')
    }
  }

  return (
    <>
      <div className={`peer-item ${type}`}>
        <div className="peer-header">
          <div className="peer-ip">{peerIp}</div>
          {type === 'banned' && (
            <div className="peer-actions">
              <button 
                className="btn btn-info-small"
                onClick={handleShowInfo}
                disabled={isLoading}
                title="Ver información del peer"
              >
                <FaInfoCircle /> {isLoading ? 'Cargando...' : 'Info'}
              </button>
              <button 
                className="btn btn-unban"
                onClick={() => onUnban(peerIp)}
                title="Desbanear este peer"
              >
                <FaUndo /> Desbanear
              </button>
            </div>
          )}
        </div>
        {type === 'slow' && (
          <div className="peer-info">
            Velocidad: {formatSpeed(peer.speed)} | 
            Tiempo: {formatTime(peer.elapsed)} / {config.timeThreshold}s | 
            Torrent: {peer.torrent}
          </div>
        )}
        {type === 'banned' && (
          <div className="peer-info">
            {unbanAt ? `Desbaneo automático en: ${timeRemaining}` : 'Baneado permanentemente'}
          </div>
        )}
      </div>

      {showModal && (
        <PeerInfoModal 
          ip={peerIp}
          data={peerData}
          onClose={() => setShowModal(false)}
        />
      )}
    </>
  )
}

const EmptyState = ({ message }) => (
  <div className="empty-state">{message}</div>
)

const PeerTables = ({ peers, config, onUnban }) => (
  <div className="tables-container">
    <div className="table-panel">
      <h3>
        <FaExclamationTriangle /> Peers Lentos Detectados
      </h3>
      <div className="peer-list">
        {peers.slow.length === 0 ? (
          <EmptyState message="No hay peers lentos detectados" />
        ) : (
          peers.slow.map((peer) => (
            <PeerItem 
              key={peer.ip} 
              peer={peer} 
              type="warning" 
              config={config}
            />
          ))
        )}
      </div>
    </div>

    <div className="table-panel">
      <h3>
        <FaBan /> Peers Baneados
      </h3>
      <div className="peer-list">
        {peers.banned.length === 0 ? (
          <EmptyState message="No hay peers baneados" />
        ) : (
          peers.banned.map((peerData) => (
            <PeerItem 
              key={peerData.ip || peerData} 
              peer={peerData} 
              type="banned" 
              config={config}
              onUnban={onUnban}
            />
          ))
        )}
      </div>
    </div>
  </div>
)

export default PeerTables