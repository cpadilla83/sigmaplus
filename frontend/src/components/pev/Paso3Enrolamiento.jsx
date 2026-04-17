import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

export default function Paso3Enrolamiento() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados } = usePEV()
  const [capturado, setCapturado] = useState(false)

  async function handleCapturar() {
    const ok = await avanzarPaso(3)
    if (ok) setCapturado(true)
  }

  const r = resultados[3]

  return (
    <div className="card">
      <h2 style={{ marginBottom: 20, fontSize: 18 }}>Paso 3 — Enrolamiento Biométrico</h2>
      {error && <div className="alert alert-error">{error}</div>}

      {!capturado ? (
        <div style={{ textAlign: 'center', padding: '32px 0' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>👆</div>
          <p style={{ color: 'var(--text-muted)', marginBottom: 20 }}>Solicite al cliente colocar el pulgar derecho en el lector</p>
          <button className="btn btn-primary" onClick={handleCapturar} disabled={loading}>
            {loading ? <><span className="spinner" /> Capturando...</> : 'Capturar Huella'}
          </button>
        </div>
      ) : (
        <>
          <div className={`alert ${r.resultadoBiometria?.enrolado ? 'alert-success' : 'alert-error'}`}>
            {r.resultadoBiometria?.enrolado
              ? `✓ Huella capturada — Calidad: ${r.resultadoBiometria.calidadHuella}% (${r.resultadoBiometria.huella})`
              : `✗ ${r.resultadoBiometria?.motivo}`}
          </div>
          {r.otpEnviado?.enviado && (
            <div className="alert alert-info">OTP enviado por SMS — caduca en {r.otpEnviado.expiracionSegundos}s</div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
            <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
            <button className="btn btn-primary" onClick={siguientePaso}>Continuar →</button>
          </div>
        </>
      )}
    </div>
  )
}
