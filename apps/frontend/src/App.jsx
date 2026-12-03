import Header from './components/Header'
import Controls from './components/Controls'
import Stats from './components/Stats'
import PeerTables from './components/PeerTables'
import LogPanel from './components/LogPanel'
import { 
  useGetStatusQuery, 
  useGetPeersQuery, 
  useGetLogsQuery,
  useStartMonitorMutation,
  useStopMonitorMutation,
  useUnbanPeerMutation
} from './store/monitorApi'
import './styles/App.css'

const App = () => {
  // RTK Query hooks con polling automático
  const { data: status } = useGetStatusQuery(undefined, { pollingInterval: 5000})
  const { data: peers } = useGetPeersQuery(undefined, { pollingInterval: 5000})
  const { data: logs } = useGetLogsQuery(undefined, { pollingInterval: 5000})

  // Mutations
  const [startMonitor] = useStartMonitorMutation()
  const [stopMonitor] = useStopMonitorMutation()
  const [unbanPeer] = useUnbanPeerMutation()

  const toggleMonitor = async () => {
    try {
      const result = status?.isRunning 
        ? await stopMonitor().unwrap()
        : await startMonitor().unwrap()
      
      if (!result.success && !status?.isRunning) {
        alert(result.message)
      }
    } catch (error) {
      alert(`Error: ${error.message || 'Error desconocido'}`)
    }
  }

  const handleUnban = async (ip) => {
    try {
      const result = await unbanPeer(ip).unwrap()
      if (!result.success) {
        alert(result.message || 'Error al desbanear peer')
      }
    } catch (error) {
      alert(`Error: ${error.message || 'Error desconocido'}`)
    }
  }

  // Default values mientras carga
  const statusData = status || {
    isRunning: false,
    stats: { activePeers: 0, slowPeersCount: 0, bannedCount: 0, activeTorrents: 0 },
    config: { qbitUrl: '', minSpeed: 0, timeThreshold: 0, checkInterval: 0 }
  }

  const peersData = peers || { slow: [], banned: [] }
  const logsData = logs || []

  return (
    <div className="app">
      <div className="container">
        <Header isRunning={statusData.isRunning} />
        <Controls 
          isRunning={statusData.isRunning}
          onToggle={toggleMonitor}
          config={statusData.config}
        />
        <Stats stats={statusData.stats} />
        <PeerTables 
          peers={peersData} 
          config={statusData.config} 
          onUnban={handleUnban} 
        />
        <LogPanel logs={logsData} />
      </div>
    </div>
  )
}

export default App