import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'
import { useCountry } from '../../hooks/useCountry'

export default function Paso1Datos() {
  const { avanzarPaso1, loading, error, clienteData } = usePEV()
  const { idDocumento } = useCountry()
  const [tipoCredito, setTipoCredito] = useState('CUPO_PLAZO')
  const [mockScenario, setMockScenario] = useState('aprobado')

  async function handleSubmit(e) {
    e.preventDefault()
    await avanzarPaso1({ cedula: clienteData.cedula, tipoCredito, mockScenario })
  }

  return (
    <>
      <h1 className="pev-step-title">Datos del Solicitante</h1>
      <p className="pev-step-sub">{clienteData?.nombres || 'Solicitante'}</p>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="mock-badge">
        ⚠️ Escenario mock:&nbsp;
        <select value={mockScenario} onChange={e => setMockScenario(e.target.value)} style={{ background: 'transparent', border: 'none', color: '#92400e', fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>
          <option value="aprobado">Aprobado</option>
          <option value="rechazado">Rechazado</option>
          <option value="error">Error de servicio</option>
        </select>
      </div>

      <div className="pev-section-label">Información del cliente</div>
      <div className="summary-row">
        <span className="sr-label">{idDocumento.labelCorto}</span>
        <span className="sr-val" style={{ fontFamily: 'var(--font-mono)' }}>{clienteData?.cedula}</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">Nombre</span>
        <span className="sr-val">{clienteData?.nombres}</span>
      </div>
      <div className="summary-row">
        <span className="sr-label">Celular</span>
        <span className="sr-val">{clienteData?.celular}</span>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="pev-section-label" style={{ marginTop: 20 }}>Tipo de crédito</div>
        <div className="tipo-grid">
          <div className={`tipo-card${tipoCredito === 'CUPO_PLAZO' ? ' tipo-card-sel' : ''}`} onClick={() => setTipoCredito('CUPO_PLAZO')}>
            <div className="tipo-card-icon">💳</div>
            <div className="tipo-card-name">Cupo con Entrada / Plazo</div>
            <div className="tipo-card-desc">Crédito a cuotas con entrada inicial y plazo fijo</div>
          </div>
          <div className={`tipo-card${tipoCredito === 'LINEA_CREDITO' ? ' tipo-card-sel' : ''}`} onClick={() => setTipoCredito('LINEA_CREDITO')}>
            <div className="tipo-card-icon">🔄</div>
            <div className="tipo-card-name">Línea de Crédito</div>
            <div className="tipo-card-desc">Crédito rotativo con límite disponible renovable</div>
          </div>
        </div>

        <div className="pev-actions">
          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? <><span className="spinner" /> Procesando...</> : 'Continuar →'}
          </button>
        </div>
      </form>
    </>
  )
}
