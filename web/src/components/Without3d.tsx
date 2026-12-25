import { Link, useLocation } from 'react-router'

/** Where the same kind of work can be done without 3D, from the page the reader is on. */
function elsewhere(path: string) {
  if (path === '/night') return { to: '/night?view=list', name: 'Use the plain list of servers' }
  if (path === '/secops') return { to: '/soc', name: 'Work SOC shifts instead, without 3D' }
  if (path === '/building') return { to: '/places', name: 'See the places as a list' }
  return { to: '/problems', name: 'Fix problems in a terminal instead' }
}

export default function Without3d({ onClick }: { onClick?: () => void }) {
  const { to, name } = elsewhere(useLocation().pathname)
  return <Link to={to} className="link" onClick={onClick}>{name}</Link>
}
