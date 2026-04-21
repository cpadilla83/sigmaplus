import { useEffect, useState } from 'react'
import { listarListas, agregarListaNegra, eliminarListaNegra } from '../api/pev'
import { useCountry } from '../hooks/useCountry'

function AgregarModal({ onClose, onAdded, idDocumento }) {
  const [form, setForm] = useState({ cedula: '', nombre: '', lista: 'INTERNA', motivo: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  function set(k, v) { setForm(prev => ({ ...prev, [k]: v })) }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    const res = await agregarListaNegra(form)
    setSaving(false)
    if (res.success) onAdded(res.data.entrada)
    else setError(res.error?.message || 'Error')
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3 className="modal-title">Agregar a Lista Negra</h3>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSave}>
          <div className="form-group">
            <label className="form-label">{idDocumento.labelCorto}</label>
            <input className="form-input" value={form.cedula} onChange={e => set('cedula', e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label">Nombre Completo</label>
            <input className="form-input" value={form.nombre} onChange={e => set('nombre', e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label">Lista</label>
            <select className="form-select" value={form.lista} onChange={e => set('lista', e.target.value)}>
              <option value="INTERNA">INTERNA</option>
              <option value="OFAC">OFAC</option>
              <option value="UIAF">UIAF</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Motivo</label>
            <input className="form-input" value={form.motivo} onChange={e => set('motivo', e.target.value)} required />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Guardando...' : 'Agregar'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function ListasNegras() {
  const [entradas, setEntradas] = useState([])
  const [mostrando, setMostrando] = useState(false)
  const [fetchError, setFetchError] = useState(null)
  const { idDocumento } = useCountry()

  useEffect(() => {
    listarListas()
      .then(res => {
        if (res.success) setEntradas(res.data.entradas)
        else setFetchError(res.error?.message || 'Error al cargar listas')
      })
      .catch(() => setFetchError('Error de conexión'))
  }, [])

  async function handleEliminar(id) {
    if (!confirm('¿Eliminar esta entrada de la lista negra?')) return
    const res = await eliminarListaNegra(id)
    if (res.success) setEntradas(prev => prev.filter(e => e.id !== id))
  }

  return (
    <div className="page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 20 }}>Listas Negras</h1>
        <button className="btn btn-primary" onClick={() => setMostrando(true)}>+ Agregar</button>
      </div>
      {fetchError && <div className="alert alert-error">{fetchError}</div>}
      <div className="card" style={{ padding: 0 }}>
        <table className="table">
          <thead>
            <tr><th>{idDocumento.labelCorto}</th><th>Nombre</th><th>Lista</th><th>Motivo</th><th>Fecha</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            {entradas.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 32 }}>Sin entradas</td></tr>
            ) : entradas.map(e => (
              <tr key={e.id}>
                <td style={{ fontFamily: 'monospace' }}>{e.cedula}</td>
                <td>{e.nombre}</td>
                <td><span className="badge badge-rechazada">{e.lista}</span></td>
                <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>{e.motivo}</td>
                <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(e.createdAt).toLocaleDateString()}</td>
                <td><button className="btn btn-danger btn-sm" onClick={() => handleEliminar(e.id)}>Eliminar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mostrando && (
        <AgregarModal
          onClose={() => setMostrando(false)}
          onAdded={entrada => { setEntradas(prev => [entrada, ...prev]); setMostrando(false) }}
          idDocumento={idDocumento}
        />
      )}
    </div>
  )
}
