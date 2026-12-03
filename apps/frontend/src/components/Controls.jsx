import { FaPlay, FaStop } from 'react-icons/fa'

const formatSpeed = (bytesPerSec) => {
  if (bytesPerSec < 1024) return `${bytesPerSec} B/s`
  if (bytesPerSec < 1048576) return `${(bytesPerSec / 1024).toFixed(2)} KB/s`
  return `${(bytesPerSec / 1048576).toFixed(2)} MB/s`
}

const Controls = ({ isRunning, onToggle, config }) => {
  const categoryFilter = config.includeCategories?.length > 0 
    ? `${config.includeCategories.join(', ')}`
    : 'Todas las categorías'

  return (
    <div className="controls">
      <div className="btn-group">
        <button 
          className={`btn btn-toggle ${isRunning ? 'btn-danger' : 'btn-success'}`}
          onClick={onToggle}
        >
          {isRunning ? (
            <>
              <FaStop /> Detener Monitor
            </>
          ) : (
            <>
              <FaPlay /> Iniciar Monitor
            </>
          )}
        </button>
      </div>
      
      <div className="config-info">
        <strong>Configuración actual:</strong> 
        {config.qbitUrl ? (
          <>
            URL: {config.qbitUrl} | 
            Velocidad mín: {formatSpeed(config.minSpeed)} | 
            Tiempo límite: {config.timeThreshold}s | 
            Intervalo: {config.checkInterval}s | 
            Categorías: {categoryFilter}
          </>
        ) : (
          ' Cargando...'
        )}
      </div>
      
      <div className="polling-indicator">
        <span className="polling-dot"></span>
        Actualización automática cada 5s
      </div>
    </div>
  )
}

export default Controls