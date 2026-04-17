import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

export default function Paso4Verificacion() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados } = usePEV()
  const [codigo, setCodigo] = useState('')
  const [verificado, setVerificado] = useState(false)

  async function handleVerificar(e) {
    e.preventDefault()
    const ok = await avanzarPaso(4, { codigo })
    if (ok) setVerificado(true)
  }

  const r = resultados[4]

  return (
    <div className="card">
      <h2 style={{ marginBottom: 20, fontSize: 18 }}>Paso 4 — Verificación OTP / IVR</h2>
      {error && <div className="alert alert-error">{error}</div>}

      {!verificado ? (
        <form onSubmit={handleVerificar}>
          <div className="alert alert-info" style={{ marginBottom: 20 }}>
            Se envió código OTP al celular registrado. En modo mock el código es <strong>123456</strong>.
          </div>
          <div className="form-group">
            <label className="form-label">Código OTP</label>
            <input className="form-input" value={codigo} onChange={e => setCodigo(e.target.value)} placeholder="123456" maxLength={6} required style={{ letterSpacing: 8, fontSize: 20, textAlign: 'center' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
            <button className="btn btn-primary" type="submit" disabled={loading || codigo.length < 4}>
              {loading ? <><span className="spinner" /> Verificando...</> : 'Verificar OTP'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className={`alert ${r.resultadoOtp?.valido ? 'alert-success' : 'alert-error'}`}>
            OTP: {r.resultadoOtp?.valido ? '✓ Válido' : `✗ ${r.resultadoOtp?.motivo}`}
          </div>
          <div className={`alert ${r.resultadoFirma?.firmado ? 'alert-success' : 'alert-error'}`}>
            Firma Digital: {r.resultadoFirma?.firmado ? `✓ Registrada (hash: ${r.resultadoFirma.hash.slice(0, 16)}...)` : `✗ ${r.resultadoFirma?.motivo}`}
          </div>
          <div className={`alert ${r.resultadoVerificacion?.verificado ? 'alert-success' : 'alert-error'}`}>
            IVR: {r.resultadoVerificacion?.verificado ? `✓ Verificado (${r.resultadoVerificacion.canal}, ${r.resultadoVerificacion.duracionSegundos}s)` : `✗ ${r.resultadoVerificacion?.motivo}`}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
            <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
            <button className="btn btn-primary" onClick={siguientePaso}>Ver Resultado →</button>
          </div>
        </>
      )}
    </div>
  )
}
