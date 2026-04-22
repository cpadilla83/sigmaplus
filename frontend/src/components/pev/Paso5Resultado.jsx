import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePEV } from '../../hooks/usePEV'
import { useCountry } from '../../hooks/useCountry'

const PROXIMOS = [
  { n: 1, color: 'var(--yellow)', title: 'Firma de contrato digital', sub: 'Correo o firma presencial' },
  { n: 2, color: 'var(--teal)', title: 'Entrega de documentos', sub: 'Pagaré y tabla de amortización' },
  { n: 3, color: 'var(--dark)', title: 'Activación en sistema de cartera', sub: 'Transferencia o presencial' },
]

export default function Paso5Resultado() {
  const { avanzarPaso, resultados, reset, error } = usePEV()
  const { moneda } = useCountry()
  const [procesado, setProcesado] = useState(false)
  const navigate = useNavigate()

  function formatCurrency(n) {
    return n != null
      ? `$${Number(n).toLocaleString(moneda.locale, { minimumFractionDigits: moneda.decimales, maximumFractionDigits: moneda.decimales })}`
      : '—'
  }

  useEffect(() => {
    if (!procesado) {
      avanzarPaso(5).then(ok => { if (ok) setProcesado(true) })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const r = resultados[5]
  const r2 = resultados[2]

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
            <p style={{ marginTop: 16, color: 'var(--text-muted)' }}>Generando resultado...</p>
          </>
        )}
      </div>
    )
  }

  const oferta = r?.oferta
  const esCupoPlazo = oferta?.tipo === 'CUPO_PLAZO'

  return (
    <>
      <div className="result-hero">
        <div className="rh-badge">✓ Crédito Pre-Aprobado</div>
        <div className="rh-name">{r?.cliente?.nombres} {r?.cliente?.apellidos} · CI {r?.cliente?.cedula}</div>
        <div className="rh-amount">{formatCurrency(oferta?.cupo)}</div>
        <div className="rh-sub">Matriz {r?.matriz} · {r?.codigoOperacion}</div>
        <div className="rh-chips">
          {esCupoPlazo && (
            <>
              <div className="rh-chip"><strong>{oferta?.plazo} meses</strong><span>Plazo</span></div>
              <div className="rh-chip"><strong>{formatCurrency(oferta?.entrada)}</strong><span>Entrada</span></div>
            </>
          )}
          {!esCupoPlazo && (
            <div className="rh-chip"><strong>Línea renovable</strong><span>Tipo</span></div>
          )}
        </div>
      </div>

      <div className="pev-section-label">Scores y validaciones</div>
      <div className="summary-row">
        <span className="sr-label">Equifax</span>
        <span className="sr-val" style={{ color: 'var(--green-dk)', fontWeight: 600 }}>{r2?.resultadoEquifax?.score} pts</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">RECOVER</span>
        <span className="sr-val" style={{ color: 'var(--green-dk)', fontWeight: 600 }}>Aprobado</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">Biometría</span>
        <span className="sr-val" style={{ color: 'var(--green-dk)', fontWeight: 600 }}>{resultados[3]?.resultadoBiometria?.confianza}%</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">OTP</span>
        <span className="sr-val" style={{ color: 'var(--green-dk)', fontWeight: 600 }}>Confirmado</span>
      </div>

      <div className="pev-section-label" style={{ marginTop: 20 }}>Próximos pasos</div>
      {PROXIMOS.map(p => (
        <div key={p.n} className="nstep" style={{ marginBottom: 8 }}>
          <div className="nstep-n" style={{ background: p.color }}>{p.n}</div>
          <div className="nstep-i">
            <div className="nstep-t">{p.title}</div>
            <div className="nstep-s">{p.sub}</div>
          </div>
          <span className="tag-gray">Pendiente</span>
        </div>
      ))}

      <div className="pev-actions" style={{ marginTop: 24 }}>
        <button className="btn btn-secondary" onClick={() => { reset(); navigate('/pev') }}>Ver Panel</button>
        <button className="btn btn-primary" onClick={() => { reset(); navigate('/pev/nueva') }}>Nueva Solicitud</button>
      </div>
    </>
  )
}
