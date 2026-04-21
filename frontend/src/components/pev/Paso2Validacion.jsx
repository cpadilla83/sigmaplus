import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePEV } from '../../hooks/usePEV'
import { useCountry } from '../../hooks/useCountry'

const CHECK_LABELS = {
  edad:           'Rango de edad (18–78 años)',
  profesion:      'Profesión restringida',
  listaNegra:     'Lista negra interna',
  fallecido:      'Fallecido — Registro Civil',
  udf:            'UDF / Cuota 0 (mora >4 meses)',
  datosRepetidos: 'Datos repetidos',
  listaBlanca:    'Lista blanca preferencial',
  equifax:        'Equifax — score, mora, cartera, demanda',
  recover:        'RECOVER — cartera propia, score, mora',
  listas:         'Listas restrictivas',
}

function buildChecks(data) {
  if (!data) return []
  const rv = data.resultadoValidaciones || {}
  const eq = data.resultadoEquifax
  const rc = data.resultadoRecover
  const ls = data.resultadoListas
  return [
    { key: 'edad',           ok: rv.edad?.ok ?? true,           detalle: rv.edad?.detalle || '' },
    { key: 'profesion',      ok: rv.profesion?.ok ?? true,       detalle: rv.profesion?.detalle || '' },
    { key: 'listaNegra',     ok: rv.listaNegra?.ok ?? true,      detalle: rv.listaNegra?.detalle || '' },
    { key: 'fallecido',      ok: rv.fallecido?.ok ?? true,       detalle: rv.fallecido?.detalle || '' },
    { key: 'udf',            ok: rv.udf?.ok ?? true,             detalle: rv.udf?.detalle || '' },
    { key: 'datosRepetidos', ok: rv.datosRepetidos?.ok ?? true,  detalle: rv.datosRepetidos?.detalle || '' },
    { key: 'listaBlanca',    ok: rv.listaBlanca?.ok ?? true,     detalle: rv.listaBlanca?.detalle || '' },
    { key: 'equifax',        ok: eq?.aprobado ?? false,          detalle: eq ? `Score ${eq.score}` : '' },
    { key: 'recover',        ok: !(rc?.enListaNegra),            detalle: rc?.enListaNegra ? rc.motivo : 'Sin antecedentes' },
    { key: 'listas',         ok: !(ls?.bloqueado),               detalle: ls?.bloqueado ? `${ls.lista}: ${ls.motivo}` : 'No figura en listas' },
  ]
}

export default function Paso2Validacion() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados, reset } = usePEV()
  const { moneda } = useCountry()
  const navigate = useNavigate()

  const [consultado, setConsultado] = useState(!!resultados[2])
  const [visibles, setVisibles] = useState(resultados[2] ? 10 : 0)

  function formatCurrency(n) {
    return n != null
      ? `$${Number(n).toLocaleString(moneda.locale, { minimumFractionDigits: moneda.decimales, maximumFractionDigits: moneda.decimales })}`
      : '—'
  }

  async function handleValidar() {
    const ok = await avanzarPaso(2)
    if (ok) { setConsultado(true); setVisibles(0) }
  }

  const r = resultados[2]
  const checks = buildChecks(r)
  const rechazado = r?.estado === 'RECHAZADA'

  useEffect(() => {
    if (!consultado || visibles >= checks.length) return
    const t = setTimeout(() => setVisibles(v => v + 1), 350)
    return () => clearTimeout(t)
  }, [consultado, visibles, checks.length])

  const todosVisibles = visibles >= checks.length

  if (!consultado) {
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
      <p className="pev-step-sub">Verificando {checks.length} criterios en tiempo real</p>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="pev-section-label">Validaciones</div>
      {checks.slice(0, visibles).map(c => (
        <div key={c.key} className="vr" style={{ animation: 'fadeIn .3s ease' }}>
          <div className={`vr-dot ${c.ok ? 'vr-dot-ok' : 'vr-dot-fail'}`} />
          <span className="vr-label">{CHECK_LABELS[c.key]}</span>
          <span className="vr-val">{c.detalle}</span>
          <span className={`tag ${c.ok ? 'tag-ok' : 'tag-fail'}`}>{c.ok ? '✓ OK' : '✗ Fallo'}</span>
        </div>
      ))}
      {!todosVisibles && (
        <div style={{ textAlign: 'center', padding: '8px 0' }}><span className="spinner" /></div>
      )}

      {todosVisibles && rechazado && (
        <div className="rejected-card" style={{ marginTop: 16 }}>
          <div className="rc-icon">✗</div>
          <div className="rc-title">Solicitud Rechazada</div>
          <div className="rc-reason">{r?.motivo}</div>
        </div>
      )}

      {todosVisibles && !rechazado && r?.oferta && (
        <>
          <div className="pev-section-label" style={{ marginTop: 20 }}>Oferta de Crédito</div>
          <div className="offer-card">
            <div className="oc-label">Cupo Aprobado</div>
            <div className="oc-tipo">{r.oferta.tipo === 'CUPO_PLAZO' ? '💳 Crédito con Entrada / Plazo' : '🔄 Línea de Crédito Rotativa'}</div>
            <div className="oc-amount">{formatCurrency(r.oferta.cupo)}</div>
            <div className="offer-pills">
              {r.oferta.tipo === 'CUPO_PLAZO' ? (
                <>
                  <span className="offer-pill">Entrada: {formatCurrency(r.oferta.entrada)}</span>
                  <span className="offer-pill">Plazo: {r.oferta.plazo} meses</span>
                </>
              ) : (
                <>
                  <span className="offer-pill">Disponible: {formatCurrency(r.oferta.cupo)}</span>
                  <span className="offer-pill">Renovable automáticamente</span>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {todosVisibles && (
        <div className="pev-actions-between" style={{ marginTop: 16 }}>
          <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
          {rechazado
            ? <button className="btn btn-primary" onClick={() => { reset(); navigate('/pev/nueva') }}>Nueva Solicitud</button>
            : <button className="btn btn-primary" onClick={siguientePaso}>Continuar →</button>
          }
        </div>
      )}
    </>
  )
}
