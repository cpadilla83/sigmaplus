import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePEV } from '../../hooks/usePEV'

function VRow({ label, ok, detalle }) {
  return (
    <div className="vr">
      <div className={`vr-dot ${ok ? 'vr-dot-ok' : 'vr-dot-fail'}`} />
      <span className="vr-label">{label}</span>
      <span className="vr-val">{detalle}</span>
    </div>
  )
}

function formatCurrency(n) {
  return n != null ? `$${Number(n).toLocaleString('es-EC', { minimumFractionDigits: 2 })}` : '—'
}

export default function Paso2Validacion() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados, reset } = usePEV()
  const navigate = useNavigate()
  const [validado, setValidado] = useState(!!resultados[2])

  async function handleValidar() {
    const ok = await avanzarPaso(2)
    if (ok) setValidado(true)
  }

  const r = resultados[2]
  const rechazado = r?.estado === 'RECHAZADA'
  const clienteNombres = resultados[1]?.solicitud?.cliente?.nombres

  if (!validado) {
    return (
      <>
        <h1 className="pev-step-title">Validación del Solicitante</h1>
        <p className="pev-step-sub">Se consultará Equifax, RECOVER y listas restrictivas</p>
        {error && <div className="alert alert-error">{error}</div>}
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <button className="btn btn-primary" onClick={handleValidar} disabled={loading}>
            {loading ? <><span className="spinner" /> Consultando burós...</> : 'Consultar Burós'}
          </button>
        </div>
      </>
    )
  }

  return (
    <>
      <h1 className="pev-step-title">Validación del Solicitante</h1>
      <p className="pev-step-sub">{clienteNombres || 'Solicitante'}</p>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="pev-section-label">Buró de Crédito</div>
      <VRow label="Equifax" ok={r?.resultadoEquifax?.aprobado} detalle={`Score ${r?.resultadoEquifax?.score ?? '—'} — ${r?.resultadoEquifax?.aprobado ? 'Aprobado' : r?.resultadoEquifax?.motivo}`} />
      <VRow label="RECOVER" ok={!r?.resultadoRecover?.enListaNegra} detalle={r?.resultadoRecover?.enListaNegra ? r.resultadoRecover.motivo : 'Sin antecedentes'} />
      <VRow label="Listas Restrictivas" ok={!r?.resultadoListas?.bloqueado} detalle={r?.resultadoListas?.bloqueado ? `${r.resultadoListas.lista}: ${r.resultadoListas.motivo}` : 'No figura en listas'} />

      <div className="pev-section-label" style={{ marginTop: 20 }}>Oferta de Crédito</div>

      {rechazado ? (
        <div className="rejected-card">
          <div className="rc-icon">✗</div>
          <div className="rc-title">Solicitud Rechazada</div>
          <div className="rc-reason">{r?.motivo}</div>
        </div>
      ) : (
        <div className="offer-card">
          <div className="oc-label">Cupo Aprobado</div>
          <div className="oc-tipo">{r?.oferta?.tipo === 'CUPO_PLAZO' ? '💳 Crédito con Entrada / Plazo' : '🔄 Línea de Crédito Rotativa'}</div>
          <div className="oc-amount">{formatCurrency(r?.oferta?.cupo)}</div>
          <div className="offer-pills">
            {r?.oferta?.tipo === 'CUPO_PLAZO' ? (
              <>
                <span className="offer-pill">Entrada: {formatCurrency(r.oferta.entrada)}</span>
                <span className="offer-pill">Plazo: {r.oferta.plazo} meses</span>
                <span className="offer-pill">Cuota: {formatCurrency(r.oferta.cuota)}/mes</span>
                <span className="offer-pill">Tasa: {(r.oferta.tasa * 100).toFixed(0)}% anual</span>
              </>
            ) : (
              <>
                <span className="offer-pill">Disponible: {formatCurrency(r?.oferta?.cupo)}</span>
                <span className="offer-pill">Tasa: {r?.oferta?.tasa != null ? (r.oferta.tasa * 100).toFixed(0) : '—'}% anual</span>
                <span className="offer-pill">Renovable automáticamente</span>
              </>
            )}
          </div>
        </div>
      )}

      <div className="pev-actions-between">
        <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
        {rechazado
          ? <button className="btn btn-primary" onClick={() => { reset(); navigate('/pev/nueva') }}>Nueva Solicitud</button>
          : <button className="btn btn-primary" onClick={siguientePaso}>Continuar →</button>
        }
      </div>
    </>
  )
}
