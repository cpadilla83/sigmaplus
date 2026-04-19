import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

function DocRow({ nombre, paginas, firmado, fechaFirma }) {
  return (
    <div className="firma-card">
      <div className="firma-icon">{firmado ? '📄' : '❌'}</div>
      <div>
        <div className="firma-label">{nombre}</div>
        <div className="firma-sub">
          {paginas} {paginas === 1 ? 'página' : 'páginas'}
          {firmado && fechaFirma && ` · Firmado ${new Date(fechaFirma).toLocaleTimeString('es-EC')}`}
        </div>
      </div>
      <span className={firmado ? 'badge-ok' : 'badge-fail'}>{firmado ? 'Firmado' : 'Pendiente'}</span>
    </div>
  )
}

export default function Paso5Documentos() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados } = usePEV()
  const [procesado, setProcesado] = useState(!!resultados[5])

  async function handleFirmar() {
    const ok = await avanzarPaso(5)
    if (ok) setProcesado(true)
  }

  const r = resultados[5]

  if (!procesado) {
    return (
      <>
        <h1 className="pev-step-title">Entrega y Firma de Documentos</h1>
        <p className="pev-step-sub">Se generarán los documentos del crédito para firma digital del cliente</p>
        {error && <div className="alert alert-error">{error}</div>}
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <button className="btn btn-primary" onClick={handleFirmar} disabled={loading}>
            {loading ? <><span className="spinner" /> Generando documentos...</> : 'Generar y Firmar Documentos'}
          </button>
        </div>
        <div className="pev-actions-between">
          <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
        </div>
      </>
    )
  }

  const docs = r?.resultadoDocumentos
  const todosF = docs?.documentosGenerados?.every(d => d.firmado)

  return (
    <>
      <h1 className="pev-step-title">Entrega y Firma de Documentos</h1>
      <p className="pev-step-sub">Documentos generados y firmados digitalmente</p>
      {error && <div className="alert alert-error">{error}</div>}

      {docs?.entregaConfirmada && (
        <div className="alert alert-success" style={{ marginBottom: 16 }}>
          Entrega confirmada · Código: <strong style={{ fontFamily: 'var(--font-mono)' }}>{docs.codigoEntrega}</strong>
        </div>
      )}

      <div className="pev-section-label">Documentos del Crédito</div>
      {docs?.documentosGenerados?.map((doc, i) => (
        <DocRow key={i} {...doc} />
      ))}

      <div className="pev-actions">
        {todosF
          ? <button className="btn btn-primary" onClick={siguientePaso}>Continuar al Desembolso →</button>
          : <button className="btn btn-secondary" disabled>Pendiente de firma</button>
        }
      </div>
    </>
  )
}
