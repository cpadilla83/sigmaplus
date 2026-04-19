import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePEV } from '../../hooks/usePEV'

function formatCurrency(n) {
  return n != null ? `$${Number(n).toLocaleString('es-EC', { minimumFractionDigits: 2 })}` : '—'
}

export default function Paso5Resultado() {
  const { avanzarPaso, resultados, solicitudId, reset, error } = usePEV()
  const [procesado, setProcesado] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!procesado) {
      avanzarPaso(5).then(ok => { if (ok) setProcesado(true) })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const r = resultados[5]

  if (!procesado) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        {error ? (
          <>
            <p style={{ color: 'var(--danger)', marginBottom: 16 }}>{error}</p>
            <button className="btn btn-primary" onClick={() => avanzarPaso(5).then(ok => { if (ok) setProcesado(true) })}>
              Reintentar
            </button>
          </>
        ) : (
          <>
            <span className="spinner" style={{ width: 40, height: 40, borderWidth: 3, borderColor: 'rgba(232,68,10,.3)', borderTopColor: 'var(--orange)' }} />
            <p style={{ marginTop: 16, color: 'var(--text-muted)' }}>Procesando desembolso...</p>
          </>
        )}
      </div>
    )
  }

  const oferta = r?.oferta
  const esCupoPlazo = oferta?.tipo === 'CUPO_PLAZO'

  function handleNueva() { reset(); navigate('/pev/nueva') }
  function handlePanel() { reset(); navigate('/pev') }

  return (
    <>
      <div className="result-hero">
        <div className="rh-icon">🎉</div>
        <div className="rh-title">¡Crédito Aprobado y Desembolsado!</div>
        <div className="rh-id">{solicitudId}</div>
      </div>

      <div className="pev-section-label">Resumen del Crédito</div>

      <div className="summary-row">
        <span className="sr-label">Tipo de Crédito</span>
        <span className="sr-val">{esCupoPlazo ? 'Cupo con Entrada / Plazo' : 'Línea de Crédito'}</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">{esCupoPlazo ? 'Cupo Aprobado' : 'Límite de Línea'}</span>
        <span className="sr-val">{formatCurrency(oferta?.cupo)}</span>
      </div>
      {esCupoPlazo && (
        <>
          <div className="summary-row">
            <span className="sr-label">Entrada Inicial</span>
            <span className="sr-val">{formatCurrency(oferta?.entrada)}</span>
          </div>
          <div className="summary-row">
            <span className="sr-label">Plazo</span>
            <span className="sr-val">{oferta?.plazo} meses</span>
          </div>
          <div className="summary-row">
            <span className="sr-label">Cuota Mensual</span>
            <span className="sr-val">{formatCurrency(oferta?.cuota)}</span>
          </div>
        </>
      )}
      <div className="summary-row">
        <span className="sr-label">Tasa Anual</span>
        <span className="sr-val">{oferta?.tasa != null ? `${(oferta.tasa * 100).toFixed(0)}%` : '—'}</span>
      </div>

      <div className="pev-actions" style={{ marginTop: 24 }}>
        <button className="btn btn-secondary" onClick={handlePanel}>Ver Panel</button>
        <button className="btn btn-primary" onClick={handleNueva}>Nueva Solicitud</button>
      </div>
    </>
  )
}
