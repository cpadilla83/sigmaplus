import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

export default function Paso3Enrolamiento() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados } = usePEV()
  const [capturado, setCapturado] = useState(!!resultados[3])

  async function handleCapturar() {
    const ok = await avanzarPaso(3)
    if (ok) setCapturado(true)
  }

  const r = resultados[3]

  return (
    <>
      <h1 className="pev-step-title">Enrolamiento Biométrico Facial</h1>
      <p className="pev-step-sub">Captura facial y envío de código OTP</p>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="bio-frame">
        <div className="bio-scanner">{capturado ? '✅' : '🤳'}</div>
        <div className="bio-status">
          {!capturado ? (
            <>
              <strong>Listo para captura facial</strong>
              Solicite al cliente mirar directamente a la cámara
            </>
          ) : (
            <>
              <strong>{r?.resultadoBiometria?.enrolado ? 'Enrolamiento Exitoso' : 'Error en Biometría'}</strong>
              {r?.resultadoBiometria?.enrolado
                ? `Confianza: ${r.resultadoBiometria.confianza}% — Liveness OK`
                : r?.resultadoBiometria?.motivo}
            </>
          )}
        </div>
      </div>

      {capturado && r?.otpEnviado?.enviado && (
        <div className="alert alert-info">
          Código OTP enviado por SMS.
          {r.otpEnviado.codigoMock && <> Mock: <strong>{r.otpEnviado.codigoMock}</strong></>}
        </div>
      )}

      <div className="pev-actions-between">
        {!capturado && <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>}
        {!capturado ? (
          <button className="btn btn-primary" onClick={handleCapturar} disabled={loading}>
            {loading ? <><span className="spinner" /> Capturando...</> : 'Capturar Rostro'}
          </button>
        ) : (
          <button className="btn btn-primary" onClick={siguientePaso}>
            Ingresar OTP →
          </button>
        )}
      </div>
    </>
  )
}
