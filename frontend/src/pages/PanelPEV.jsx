import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listarSolicitudes } from '../api/pev'
import { useAuth } from '../hooks/useAuth'
import { useCountry } from '../hooks/useCountry'

const ESTADOS = ['', 'INICIADA', 'PRECALIFICADA', 'ENROLAMIENTO', 'VERIFICACION', 'APROBADA', 'RECHAZADA']

export default function PanelPEV() {
  const [data, setData] = useState(null)
  const [estadoFiltro, setEstadoFiltro] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(null)
  const { user } = useAuth()
  const { moneda, idDocumento } = useCountry()
  const navigate = useNavigate()

  useEffect(() => {
    setLoading(true)
    setFetchError(null)
    listarSolicitudes({ page, limit: 10, ...(estadoFiltro && { estado: estadoFiltro }) })
      .then(res => {
        if (res.success) setData(res.data)
        else setFetchError(res.error?.message || 'Error al cargar solicitudes')
      })
      .catch(() => setFetchError('Error de conexión'))
      .finally(() => setLoading(false))
  }, [page, estadoFiltro])

  return (
    <div className="page-wide">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 20 }}>Panel PEV</h1>
        {user?.rol === 'ANALISTA_PEV' && (
          <button className="btn btn-primary" onClick={() => navigate('/pev/nueva')}>+ Nueva Solicitud</button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {ESTADOS.map(e => (
          <button key={e || 'todos'} className={`btn btn-sm ${estadoFiltro === e ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { setEstadoFiltro(e); setPage(1) }}>
            {e || 'Todos'}
          </button>
        ))}
      </div>

      <div className="card" style={{ padding: 0 }}>
        {fetchError && <div className="alert alert-error" style={{ margin: 16 }}>{fetchError}</div>}
        {loading ? (
          <div style={{ padding: 48, textAlign: 'center' }}><span className="spinner" /></div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>ID</th><th>{idDocumento.labelCorto}</th><th>Cliente</th><th>Monto</th><th>Plazo</th>
                <th>Estado</th><th>Analista</th><th>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {data?.solicitudes?.length === 0 ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 32 }}>No hay solicitudes</td></tr>
              ) : data?.solicitudes?.map(s => (
                <tr key={s.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{s.id.slice(0, 8)}…</td>
                  <td>{s.cliente?.cedula}</td>
                  <td>{s.cliente?.nombres} {s.cliente?.apellidos}</td>
                  <td>{s.cupoOfertado != null
                    ? `$${Number(s.cupoOfertado).toLocaleString(moneda.locale, { minimumFractionDigits: moneda.decimales, maximumFractionDigits: moneda.decimales })}`
                    : '—'}</td>
                  <td>{s.plazo}m</td>
                  <td><span className={`badge badge-${s.estado?.toLowerCase()}`}>{s.estado}</span></td>
                  <td>{s.usuario?.nombre}</td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(s.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {data && data.pages > 1 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'center' }}>
          <button className="btn btn-secondary btn-sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>‹ Ant</button>
          <span style={{ padding: '5px 12px', color: 'var(--text-muted)' }}>{page} / {data.pages}</span>
          <button className="btn btn-secondary btn-sm" disabled={page === data.pages} onClick={() => setPage(p => p + 1)}>Sig ›</button>
        </div>
      )}
    </div>
  )
}
