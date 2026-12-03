import { FaLock } from 'react-icons/fa'

const Header = ({ isRunning }) => (
  <div className="header">
    <h1>
      <FaLock />
      U.S.I.B
      <span className={`status ${isRunning ? 'running' : 'stopped'}`}>
        {isRunning ? 'En Ejecución' : 'Detenido'}
      </span>
    </h1>
    <p className="subtitle">
      U Scratch I Ban
    </p>
  </div>
)

export default Header