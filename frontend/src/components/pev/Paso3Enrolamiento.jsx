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
    <>
      <h1 className="pev-step-title">Enrolamiento Biométrico</h1>
      <p className="pev-step-sub">Captura de huella dactilar y envío de código OTP</p>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="bio-frame">
        <div className="bio-scanner">{capturado ? '✅' : '👆'}</div>
        <div className="bio-status">
          {!capturado ? (
            <>
              <strong>Listo para capturar</strong>
              Solicite al cliente colocar el dedo en el lector
            </>
          ) : (
            <>
              <strong>{r?.resultadoBiometria?.enrolado ? 'Enrolamiento Exitoso' : 'Error en Biometría'}</strong>
              {r?.resultadoBiometria?.enrolado
                ? `Calidad: ${r.resultadoBiometria.calidadHuella}% — ${r.resultadoBiometria.huella}`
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
            {loading ? <><span className="spinner" /> Capturando...</> : 'Capturar Huella'}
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
