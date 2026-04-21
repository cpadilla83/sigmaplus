import { useEffect, useRef, useState } from 'react'
import { usePEV } from '../../hooks/usePEV'
import { useCountry } from '../../hooks/useCountry'

export default function ModalLPDP({ onClose }) {
  const { enviarConsent, verificarConsent, completarConsent, clienteData, loading, error } = usePEV()
  const { idDocumento, telefono, consentimiento } = useCountry()

  const [fase, setFase] = useState('cedula')
  const [cedula, setCedula] = useState('')
  const [celular, setCelular] = useState('')
  const [email, setEmail] = useState('')
  const [mockScenario, setMockScenario] = useState('aprobado')
  const pollRef = useRef(null)

  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [])

  function idValido() {
    if (idDocumento.longitud !== null) return cedula.length === idDocumento.longitud
    return new RegExp(idDocumento.regex).test(cedula)
  }

  async function handleBuscar() {
    if (!idValido()) return
    setFase('contacto')
  }

  async function handleEnviarConsent() {
    const token = await enviarConsent({ cedula, celular, email, mockScenario })
    if (!token) return
    setFase('espera')
    pollRef.current = setInterval(async () => {
      const aceptado = await verificarConsent(token)
      if (aceptado) {
        clearInterval(pollRef.current)
        completarConsent()
      }
    }, 2000)
  }

  return (
    <div className="modal-overlay">
      <div className="modal-box">
        <div className="modal-header">
          <div className="modal-logo-row">
            <div className="modal-sigma">Σ</div>
            <div>
              <div className="modal-brand">SIGMA+</div>
              <div className="modal-brand-sub">Biometric</div>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          {fase === 'cedula' && (
            <>
              <div className="modal-title">Nueva solicitud PEV</div>
              <div className="modal-sub">Ingrese el {idDocumento.labelCorto} — el sistema calculará el cupo automáticamente</div>
              {error && <div className="alert alert-error">{error}</div>}
              <div className="cedula-wrap">
                <span className="cedula-ic">👤</span>
                <input
                  className="form-input cedula-input"
                  type="tel"
                  inputMode="numeric"
                  maxLength={idDocumento.longitud || 12}
                  placeholder={idDocumento.placeholder}
                  value={cedula}
                  onChange={e => setCedula(e.target.value.replace(/\s/g, ''))}
                  onKeyDown={e => e.key === 'Enter' && idValido() && handleBuscar()}
                />
              </div>
              <div className="cedula-hint">{idDocumento.hint}</div>
              <div className="mock-badge">
                ⚠️ Escenario:&nbsp;
                <select value={mockScenario} onChange={e => setMockScenario(e.target.value)} style={{ background: 'transparent', border: 'none', fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>
                  <option value="aprobado">Aprobado</option>
                  <option value="rechazado">Rechazado</option>
                </select>
              </div>
              <div className="modal-actions">
                <button className="btn btn-secondary" onClick={onClose}>Cancelar</button>
                <button className="btn btn-teal" onClick={handleBuscar} disabled={!idValido() || loading}>
                  {loading ? <><span className="spinner" /> Consultando...</> : 'Consultar →'}
                </button>
              </div>
            </>
          )}

          {fase === 'contacto' && (
            <>
              <div className="modal-title">Datos de contacto</div>
              <div className="modal-sub">Requeridos para enviar el consentimiento ({consentimiento.ley})</div>
              {error && <div className="alert alert-error">{error}</div>}
              <div className="form-group">
                <label className="form-label">Número de celular</label>
                <input className="form-input" type="tel" placeholder={telefono.placeholder} value={celular} onChange={e => setCelular(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Correo electrónico</label>
                <input className="form-input" type="email" placeholder="cliente@correo.com" value={email} onChange={e => setEmail(e.target.value)} />
              </div>
              <div className="modal-actions">
                <button className="btn btn-secondary" onClick={() => setFase('cedula')}>← Atrás</button>
                <button className="btn btn-teal" onClick={handleEnviarConsent} disabled={!celular || !email || loading}>
                  {loading ? <><span className="spinner" /> Enviando...</> : 'Enviar consentimiento →'}
                </button>
              </div>
            </>
          )}

          {fase === 'espera' && (
            <>
              <div className="modal-title">Esperando aceptación</div>
              <div className="modal-sub" style={{ textAlign: 'center', padding: '24px 0' }}>
                <span className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
                <p style={{ marginTop: 16, color: 'var(--text-muted)' }}>
                  Se envió SMS y correo a <strong>{clienteData?.nombres || cedula}</strong>.<br />
                  Esperando que el cliente acepte desde su teléfono...
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
