import { useEffect, useRef, useState } from 'react'
import { usePEV } from '../../hooks/usePEV'

function OTPInput({ value, onChange }) {
  const refs = useRef([])
  function handleKeyDown(i, e) {
    if (e.key === 'Backspace') {
      e.preventDefault()
      onChange(value.slice(0, i) + value.slice(i + 1))
      if (i > 0) refs.current[i - 1]?.focus()
    } else if (/^\d$/.test(e.key)) {
      e.preventDefault()
      const nv = (value.slice(0, i) + e.key + value.slice(i + 1)).slice(0, 6)
      onChange(nv)
      if (i < 5) refs.current[i + 1]?.focus()
    }
  }
  return (
    <div className="otp-boxes">
      {[0,1,2,3,4,5].map(i => (
        <input key={i} ref={el => refs.current[i] = el} type="text" inputMode="numeric" maxLength={1}
          value={value[i] || ''} onChange={() => {}} onKeyDown={e => handleKeyDown(i, e)}
          onClick={() => refs.current[i]?.select()}
          className={`otp-box${value[i] ? ' otp-box-filled' : i === value.length ? ' otp-box-active' : ''}`} />
      ))}
    </div>
  )
}

const VERIF_LABELS = {
  OTP_TITULAR: 'OTP al titular',
  TEL_REF1: 'Verificación ref. 1',
  TEL_REF2: 'Verificación ref. 2',
  DOMICILIO: 'Verificación domicilio',
  LABORAL: 'Verificación laboral',
}

export default function Paso4Verificacion() {
  const { avanzarPaso, siguientePaso, loading, error, resultados } = usePEV()
  const [codigo, setCodigo] = useState('')
  const [verificado, setVerificado] = useState(!!resultados[4])
  const [visiblesVerif, setVisiblesVerif] = useState(0)

  const r = resultados[4]
  const r2 = resultados[2]
  const tier = r2?.verificacionTier || 'T1'
  const verificaciones = r?.verificaciones || r2?.verificacionesDisparadas || []
  const necesitaOTP = tier !== 'T1'

  useEffect(() => {
    if (verificado || verificaciones.length === 0) return
    if (visiblesVerif >= verificaciones.length) return
    const t = setTimeout(() => setVisiblesVerif(v => v + 1), 600)
    return () => clearTimeout(t)
  }, [visiblesVerif, verificaciones.length, verificado])

  async function handleVerificar(e) {
    e.preventDefault()
    const ok = await avanzarPaso(4, necesitaOTP ? { codigo } : {})
    if (ok) setVerificado(true)
  }

  if (verificado) {
    return (
      <>
        <h1 className="pev-step-title">Verificación OTP y Firma</h1>
        <p className="pev-step-sub">Verificaciones completadas</p>
        <div className="pev-section-label">Estado de verificaciones</div>
        {(r?.verificaciones || []).map((v, i) => (
          <div key={i} className="firma-card">
            <div className="firma-icon">✅</div>
            <div>
              <div className="firma-label">{VERIF_LABELS[v.tipo] || v.tipo}</div>
              <div className="firma-sub">Completada</div>
            </div>
            <span className="badge-ok">OK</span>
          </div>
        ))}
        {tier === 'T1' && (
          <div className="alert alert-info">Sin verificaciones adicionales requeridas para este perfil (Tier T1).</div>
        )}
        <div className="pev-actions">
          <button className="btn btn-primary" onClick={siguientePaso}>Ver Resultado →</button>
        </div>
      </>
    )
  }

  return (
    <>
      <h1 className="pev-step-title">Verificación</h1>
      <p className="pev-step-sub">Tier de verificación: <strong>{tier}</strong> — verificaciones iniciadas en paralelo desde Paso 2</p>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="pev-section-label">Estado de verificaciones</div>

      {tier === 'T1' && (
        <div className="alert alert-info">Sin verificaciones adicionales requeridas para este perfil.</div>
      )}

      {verificaciones.slice(0, visiblesVerif).map((v, i) => (
        <div key={i} className="firma-card" style={{ animation: 'fadeIn .3s ease' }}>
          <div className="firma-icon">{v.estado === 'COMPLETADA' ? '✅' : '🟡'}</div>
          <div>
            <div className="firma-label">{VERIF_LABELS[v.tipo] || v.tipo}</div>
            <div className="firma-sub">{v.estado === 'COMPLETADA' ? 'Completada' : v.estado === 'EN_PROCESO' ? 'En proceso...' : 'Enviado'}</div>
          </div>
          <span className={v.estado === 'COMPLETADA' ? 'badge-ok' : 'badge-pending'}>{v.estado === 'COMPLETADA' ? 'OK' : '...'}</span>
        </div>
      ))}

      {visiblesVerif < verificaciones.length && (
        <div style={{ textAlign: 'center', padding: '8px 0' }}><span className="spinner" /></div>
      )}

      {visiblesVerif >= verificaciones.length && necesitaOTP && (
        <form onSubmit={handleVerificar} style={{ marginTop: 16 }}>
          <div className="pev-section-label">Código OTP del titular</div>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 8, textAlign: 'center' }}>
            Código enviado al celular del cliente. En modo mock: <strong>123456</strong>.
          </p>
          <OTPInput value={codigo} onChange={setCodigo} />
          <div className="pev-actions">
            <button className="btn btn-primary" type="submit" disabled={loading || codigo.length < 6}>
              {loading ? <><span className="spinner" /> Verificando...</> : 'Verificar OTP →'}
            </button>
          </div>
        </form>
      )}

      {visiblesVerif >= verificaciones.length && !necesitaOTP && (
        <form onSubmit={handleVerificar} style={{ marginTop: 16 }}>
          <div className="pev-actions">
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? <><span className="spinner" /> Procesando...</> : 'Continuar →'}
            </button>
          </div>
        </form>
      )}
    </>
  )
}
