import { useState } from 'react'
import { usePEV } from '../../hooks/usePEV'
import { useCountry } from '../../hooks/useCountry'

function SectionLabel({ children, style }) {
  return <div className="pev-section-label" style={style}>{children}</div>
}

function UploadBox({ label, done, onUpload }) {
  return (
    <div className="fld">
      <div className="flbl">{label}</div>
      <div className={`upload-box${done ? ' upload-box-ok' : ''}`} onClick={onUpload} style={{ cursor: 'pointer', textAlign: 'center', padding: 14 }}>
        {done
          ? <><div style={{ fontSize: 22 }}>✅</div><div style={{ fontSize: 12, color: 'var(--teal)', fontWeight: 500 }}>Cargado correctamente</div></>
          : <><div style={{ fontSize: 22 }}>📷</div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Tomar foto o subir</div></>
        }
      </div>
    </div>
  )
}

export default function Paso3Enrolamiento() {
  const { avanzarPaso, siguientePaso, retroceder, loading, error, resultados, clienteData } = usePEV()
  const { idDocumento, telefono } = useCountry()
  const [capturado, setCapturado] = useState(!!resultados[3])

  const [cedulaFrontal, setCedulaFrontal] = useState(false)
  const [cedulaReverso, setCedulaReverso] = useState(false)

  const [celular, setCelular] = useState(clienteData?.celular || '')
  const [correo, setCorreo] = useState(clienteData?.email || '')
  const [direccion, setDireccion] = useState('')
  const [ciudad, setCiudad] = useState('')
  const [sector, setSector] = useState('')

  const [empresa, setEmpresa] = useState('')
  const [cargo, setCargo] = useState('')
  const [ingreso, setIngreso] = useState('')
  const [tiempoEmpresa, setTiempoEmpresa] = useState('>2años')

  const [ref1, setRef1] = useState({ nombre: '', parentesco: '', telefono: '' })
  const [ref2, setRef2] = useState({ nombre: '', parentesco: '', telefono: '' })

  const r = resultados[3]

  async function handleCapturar() {
    const ok = await avanzarPaso(3, {
      documentos: { cedulaFrontal, cedulaReverso },
      contacto: { celular, email: correo, direccion, ciudad, sector },
      laboral: { empresa, cargo, ingreso: parseFloat(ingreso) || 0, tiempoEmpresa },
      referencias: [
        { nombre: ref1.nombre, parentesco: ref1.parentesco, telefono: ref1.telefono },
        { nombre: ref2.nombre, parentesco: ref2.parentesco, telefono: ref2.telefono },
      ],
    })
    if (ok) setCapturado(true)
  }

  if (capturado) {
    return (
      <>
        <h1 className="pev-step-title">Enrolamiento Biométrico</h1>
        <p className="pev-step-sub">Datos capturados correctamente</p>
        <div className="bio-frame">
          <div className="bio-scanner">✅</div>
          <div className="bio-status">
            <strong>{r?.resultadoBiometria?.enrolado ? 'Enrolamiento Exitoso' : 'Error en Biometría'}</strong>
            {r?.resultadoBiometria?.enrolado
              ? `Confianza: ${r.resultadoBiometria.confianza}% — Liveness OK`
              : r?.resultadoBiometria?.motivo}
          </div>
        </div>
        {r?.otpEnviado?.enviado && (
          <div className="alert alert-info">
            Verificaciones iniciadas en paralelo.
            {r.otpEnviado?.codigoMock && <> OTP Mock: <strong>{r.otpEnviado.codigoMock}</strong></>}
          </div>
        )}
        <div className="pev-actions">
          <button className="btn btn-primary" onClick={siguientePaso}>Ir a Verificación →</button>
        </div>
      </>
    )
  }

  return (
    <>
      <h1 className="pev-step-title">Enrolamiento Biométrico</h1>
      <p className="pev-step-sub">Captura facial, documentos y datos del solicitante</p>
      {error && <div className="alert alert-error">{error}</div>}

      <SectionLabel>Captura facial y documentos</SectionLabel>
      <div className="bio-frame" style={{ marginBottom: 14 }}>
        <div className="bio-scanner">🤳</div>
        <div className="bio-status">
          <strong>Listo para captura facial</strong>
          Solicite al cliente mirar directamente a la cámara
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
        <UploadBox label={`${idDocumento.labelCorto.toUpperCase()} FRONTAL`} done={cedulaFrontal} onUpload={() => setCedulaFrontal(true)} />
        <UploadBox label={`${idDocumento.labelCorto.toUpperCase()} REVERSO`} done={cedulaReverso} onUpload={() => setCedulaReverso(true)} />
      </div>

      <SectionLabel>Contacto y domicilio</SectionLabel>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label className="form-label">Celular</label>
          <input className="form-input" value={celular} onChange={e => setCelular(e.target.value)} placeholder={telefono.placeholder} />
        </div>
        <div className="form-group">
          <label className="form-label">Correo electrónico</label>
          <input className="form-input" type="email" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="cliente@correo.com" />
        </div>
      </div>
      <div className="form-group">
        <label className="form-label">Dirección domicilio</label>
        <input className="form-input" value={direccion} onChange={e => setDireccion(e.target.value)} placeholder="Av. Principal N32-185" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label className="form-label">Ciudad</label>
          <input className="form-input" value={ciudad} onChange={e => setCiudad(e.target.value)} placeholder="Ciudad" />
        </div>
        <div className="form-group">
          <label className="form-label">Sector</label>
          <input className="form-input" value={sector} onChange={e => setSector(e.target.value)} placeholder="Sector / Barrio" />
        </div>
      </div>

      <SectionLabel style={{ marginTop: 8 }}>Datos laborales</SectionLabel>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label className="form-label">Empresa</label>
          <input className="form-input" value={empresa} onChange={e => setEmpresa(e.target.value)} placeholder="Nombre de empresa" />
        </div>
        <div className="form-group">
          <label className="form-label">Cargo</label>
          <input className="form-input" value={cargo} onChange={e => setCargo(e.target.value)} placeholder="Cargo actual" />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label className="form-label">Ingreso mensual</label>
          <input className="form-input" type="number" value={ingreso} onChange={e => setIngreso(e.target.value)} placeholder="0.00" />
        </div>
        <div className="form-group">
          <label className="form-label">Tiempo en empresa</label>
          <select className="form-input" value={tiempoEmpresa} onChange={e => setTiempoEmpresa(e.target.value)}>
            <option value=">2años">Más de 2 años</option>
            <option value="1-2años">1-2 años</option>
            <option value="6-12meses">6-12 meses</option>
            <option value="<6meses">Menos de 6 meses</option>
          </select>
        </div>
      </div>

      <SectionLabel style={{ marginTop: 8 }}>Referencias personales <span style={{ fontWeight: 400, fontSize: 11 }}>(2 requeridas)</span></SectionLabel>
      {[{ state: ref1, set: setRef1, n: 1 }, { state: ref2, set: setRef2, n: 2 }].map(({ state, set, n }) => (
        <div key={n} style={{ background: 'var(--bg-2)', borderRadius: 8, padding: 12, marginBottom: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Referencia {n}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Nombre</label>
              <input className="form-input" value={state.nombre} onChange={e => set(s => ({ ...s, nombre: e.target.value }))} placeholder="Nombre completo" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Parentesco</label>
              <input className="form-input" value={state.parentesco} onChange={e => set(s => ({ ...s, parentesco: e.target.value }))} placeholder="Hermano/a, Amigo/a..." />
            </div>
          </div>
          <div className="form-group" style={{ marginTop: 10, marginBottom: 0 }}>
            <label className="form-label">Teléfono</label>
            <input className="form-input" value={state.telefono} onChange={e => set(s => ({ ...s, telefono: e.target.value }))} placeholder={telefono.placeholder} />
          </div>
        </div>
      ))}

      <div className="pev-actions-between" style={{ marginTop: 16 }}>
        <button className="btn btn-secondary" onClick={retroceder}>← Atrás</button>
        <button className="btn btn-primary" onClick={handleCapturar} disabled={loading || !ref1.nombre || !ref1.telefono || !ref2.nombre || !ref2.telefono}>
          {loading ? <><span className="spinner" /> Capturando...</> : 'Capturar y Continuar →'}
        </button>
      </div>
    </>
  )
}
