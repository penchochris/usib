import { useEffect, useRef } from 'react'
import { FaFileAlt } from 'react-icons/fa'

const LogEntry = ({ log }) => {
  const time = new Date(log.timestamp).toLocaleTimeString()
  return (
    <div className={`log-entry ${log.type}`}>
      [{time}] {log.message}
    </div>
  )
}

const LogPanel = ({ logs }) => {
  const logContainerRef = useRef(null)

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight
    }
  }, [logs])

  return (
    <div className="log-panel">
      <h3>
        <FaFileAlt /> Log de Actividad
      </h3>
      <div className="log-container" ref={logContainerRef}>
        {logs.length === 0 ? (
          <div className="log-entry info">Conectando con el servidor...</div>
        ) : (
          logs.map((log, index) => (
            <LogEntry key={index} log={log} />
          ))
        )}
      </div>
    </div>
  )
}

export default LogPanel
