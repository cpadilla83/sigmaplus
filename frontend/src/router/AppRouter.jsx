import { BrowserRouter, Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import Login from '../pages/Login'
import PanelPEV from '../pages/PanelPEV'
import NuevaSolicitud from '../pages/NuevaSolicitud'
import MatricesRiesgo from '../pages/MatricesRiesgo'
import ListasNegras from '../pages/ListasNegras'

function Nav() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await signOut()
    navigate('/login')
  }

  return (
    <nav className="nav">
      <span className="nav-brand">Sigma+</span>
      <NavLink to="/pev" className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>Panel PEV</NavLink>
      {user?.rol === 'ANALISTA_PEV' && (
        <NavLink to="/pev/nueva" className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>Nueva Solicitud</NavLink>
      )}
      {user?.rol === 'ADMIN' && (
        <>
          <NavLink to="/pev/matrices" className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>Matrices</NavLink>
          <NavLink to="/pev/listas" className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>Listas Negras</NavLink>
        </>
      )}
      <span className="nav-spacer" />
      <span className="nav-user">{user?.nombre} · {user?.rol}</span>
      <button className="btn btn-secondary btn-sm" onClick={handleLogout}>Salir</button>
    </nav>
  )
}

function RequireAuth({ children }) {
  const { user } = useAuth()
  if (user === undefined) return <div style={{ padding: 24 }}>Cargando...</div>
  if (!user) return <Navigate to="/login" replace />
  return children
}

function RequireRol({ rol, children }) {
  const { user } = useAuth()
  if (!user || user.rol !== rol) return <Navigate to="/pev" replace />
  return children
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/*" element={
          <RequireAuth>
            <>
              <Nav />
              <Routes>
                <Route path="/pev" element={<PanelPEV />} />
                <Route path="/pev/nueva" element={
                  <RequireRol rol="ANALISTA_PEV"><NuevaSolicitud /></RequireRol>
                } />
                <Route path="/pev/matrices" element={
                  <RequireRol rol="ADMIN"><MatricesRiesgo /></RequireRol>
                } />
                <Route path="/pev/listas" element={
                  <RequireRol rol="ADMIN"><ListasNegras /></RequireRol>
                } />
                <Route path="*" element={<Navigate to="/pev" replace />} />
              </Routes>
            </>
          </RequireAuth>
        } />
      </Routes>
    </BrowserRouter>
  )
}
