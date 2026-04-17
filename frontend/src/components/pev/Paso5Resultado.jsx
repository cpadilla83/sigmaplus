import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePEV } from '../../hooks/usePEV'

export default function Paso5Resultado() {
  const { avanzarPaso, resultados, solicitudId, reset, error } = usePEV()
  const [calculado, setCalculado] = useState(false)
  const navigate = useNavigate()

  // eslint-disable-next-line react-hooks/exhaustive-deps -- run-once on mount; avanzarPaso is stable at step 5
  useEffect(() => {
    if (!calculado) {
      avanzarPaso(5).then(ok => { if (ok) setCalculado(true) })
    }
  }, [])

  const r = resultados[5]

  if (!calculado) return (
    <div className="card" style={{ textAlign: 'center', padding: 48 }}>
      {error ? (
        <>
          <p style={{ color: 'var(--danger)', marginBottom: 16 }}>{error}</p>
          <button className="btn btn-primary" onClick={() => avanzarPaso(5).then(ok => { if (ok) setCalculado(true) })}>
            Reintentar
          </button>
        </>
      ) : (
        <>
          <span className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }} />
          <p style={{ marginTop: 16, color: 'var(--text-muted)' }}>Calculando resultado final...</p>
        </>
      )}
    </div>
  )

  const aprobado = r?.estadoFinal === 'APROBADA'

  function handleNueva() { reset(); navigate('/pev/nueva') }
  function handlePanel() { reset(); navigate('/pev') }

  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 64, marginBottom: 16, color: aprobado ? 'var(--success)' : 'var(--danger)' }}>
        {aprobado ? '✓' : '✗'}
      </div>
      <h2 style={{ fontSize: 28, fontWeight: 700, color: aprobado ? 'var(--success)' : 'var(--danger)', marginBottom: 8 }}>
        {aprobado ? 'SOLICITUD APROBADA' : 'SOLICITUD RECHAZADA'}
      </h2>
      {r?.motivo && (
        <p style={{ color: 'var(--text-muted)', marginBottom: 24 }}>Motivo: {r.motivo}</p>
      )}
      <div style={{ background: 'var(--surface-2)', borderRadius: 'var(--radius)', padding: 16, marginBottom: 24, textAlign: 'left' }}>
        <table className="table">
          <tbody>
            <tr><td style={{ color: 'var(--text-muted)' }}>ID Solicitud</td><td>{solicitudId}</td></tr>
            <tr><td style={{ color: 'var(--text-muted)' }}>Estado Final</td><td><span className={`badge badge-${r?.estadoFinal?.toLowerCase()}`}>{r?.estadoFinal}</span></td></tr>
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
        <button className="btn btn-secondary" onClick={handlePanel}>Ver Panel</button>
        <button className="btn btn-primary" onClick={handleNueva}>Nueva Solicitud</button>
      </div>
    </div>
  )
}
