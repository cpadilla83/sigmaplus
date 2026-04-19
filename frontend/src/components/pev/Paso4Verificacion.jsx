import { useRef, useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

function OTPInput({ value, onChange }) {
  const refs = useRef([])

  function handleKeyDown(i, e) {
    if (e.key === 'Backspace') {
      e.preventDefault()
      const newVal = value.slice(0, i) + value.slice(i + 1)
      onChange(newVal)
      if (i > 0) refs.current[i - 1]?.focus()
    } else if (/^\d$/.test(e.key)) {
      e.preventDefault()
      const newVal = (value.slice(0, i) + e.key + value.slice(i + 1)).slice(0, 6)
      onChange(newVal)
      if (i < 5) refs.current[i + 1]?.focus()
    }
  }

  return (
    <div className="otp-boxes">
      {[0, 1, 2, 3, 4, 5].map(i => (
        <input
          key={i}
          ref={el => refs.current[i] = el}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={value[i] || ''}
          onChange={() => {}}
          onKeyDown={e => handleKeyDown(i, e)}
          onClick={() => refs.current[i]?.select()}
          className={`otp-box${value[i] ? ' otp-box-filled' : i === value.length ? ' otp-box-active' : ''}`}
        />
      ))}
    </div>
  )
}

function FirmaCard({ label, sub, ok }) {
  return (
    <div className="firma-card">
      <div className="firma-icon">{ok ? '✅' : '❌'}</div>
      <div>
        <div className="firma-label">{label}</div>
        <div className="firma-sub">{sub}</div>
      </div>
      <span className={ok ? 'badge-ok' : 'badge-fail'}>{ok ? 'OK' : 'Error'}</span>
    </div>
  )
}

export default function Paso4Verificacion() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados } = usePEV()
  const [codigo, setCodigo] = useState('')
  const [verificado, setVerificado] = useState(!!resultados[4])

  async function handleVerificar(e) {
    e.preventDefault()
    const ok = await avanzarPaso(4, { codigo })
    if (ok) setVerificado(true)
  }

  const r = resultados[4]

  return (
    <>
      <h1 className="pev-step-title">Verificación OTP y Firma</h1>
      <p className="pev-step-sub">Ingrese el código recibido por SMS para confirmar</p>
      {error && <div className="alert alert-error">{error}</div>}

      {!verificado ? (
        <form onSubmit={handleVerificar}>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 8, textAlign: 'center' }}>
            Código enviado al celular del cliente. En modo mock use <strong>123456</strong>.
          </p>
          <OTPInput value={codigo} onChange={setCodigo} />
          <p style={{ fontSize: 11, color: 'var(--text-light)', textAlign: 'center', marginBottom: 20 }}>
            Código enviado al celular registrado
          </p>
          <div className="pev-actions-between">
            <button type="button" className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
            <button className="btn btn-primary" type="submit" disabled={loading || codigo.length < 6}>
              {loading ? <><span className="spinner" /> Verificando...</> : 'Verificar →'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="pev-section-label">Resultados de Verificación</div>
          <FirmaCard
            label="Código OTP"
            sub={r?.resultadoOtp?.valido ? 'Verificado correctamente' : r?.resultadoOtp?.motivo}
            ok={r?.resultadoOtp?.valido}
          />
          <FirmaCard
            label="Firma Digital"
            sub={r?.resultadoFirma?.firmado ? `Hash: ${r.resultadoFirma.hash?.slice(0, 16)}...` : r?.resultadoFirma?.motivo}
            ok={r?.resultadoFirma?.firmado}
          />
          <FirmaCard
            label="Verificación de Identidad"
            sub={r?.resultadoVerificacion?.verificado ? `Canal ${r.resultadoVerificacion.canal} — ${r.resultadoVerificacion.duracionSegundos}s` : r?.resultadoVerificacion?.motivo}
            ok={r?.resultadoVerificacion?.verificado}
          />
          <div className="pev-actions">
            <button className="btn btn-primary" onClick={siguientePaso}>Finalizar →</button>
          </div>
        </>
      )}
    </>
  )
}
