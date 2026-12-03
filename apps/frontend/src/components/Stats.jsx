import { FaUsers, FaExclamationTriangle, FaBan, FaDownload } from 'react-icons/fa'

const StatCard = ({ value, label, icon: Icon, type }) => (
  <div className={`stat-card stat-${type}`}>
    <div className="stat-icon">
      <Icon />
    </div>
    <div className="stat-value">{value}</div>
    <div className="stat-label">{label}</div>
  </div>
)

const Stats = ({ stats }) => (
  <div className="stats">
    <StatCard icon={FaUsers} value={stats.activePeers} label="Peers Activos" type="info" />
    <StatCard icon={FaExclamationTriangle} value={stats.slowPeersCount} label="Peers Lentos" type="warning" />
    <StatCard icon={FaBan} value={stats.bannedCount} label="Peers Baneados" type="error" />
    <StatCard icon={FaDownload} value={stats.activeTorrents} label="Torrents Activos" type="success" />
  </div>
)

export default Stats
