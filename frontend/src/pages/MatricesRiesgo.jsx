import { useEffect, useState } from 'react'
import { listarMatrices, actualizarMatriz } from '../api/pev'

function EditModal({ matriz, onClose, onSaved }) {
  const [form, setForm] = useState({ umbralBajo: matriz.umbralBajo, umbralMedio: matriz.umbralMedio, umbralAlto: matriz.umbralAlto, descripcion: matriz.descripcion || '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  function set(k, v) { setForm(prev => ({ ...prev, [k]: v })) }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    const res = await actualizarMatriz(matriz.id, { umbralBajo: parseFloat(form.umbralBajo), umbralMedio: parseFloat(form.umbralMedio), umbralAlto: parseFloat(form.umbralAlto), descripcion: form.descripcion })
    setSaving(false)
    if (res.success) onSaved(res.data.matriz)
    else setError(res.error?.message || 'Error')
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3 className="modal-title">Editar Matriz — {matriz.variable}</h3>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSave}>
          {['umbralBajo', 'umbralMedio', 'umbralAlto'].map(k => (
            <div className="form-group" key={k}>
              <label className="form-label">{k === 'umbralBajo' ? 'Umbral Bajo' : k === 'umbralMedio' ? 'Umbral Medio' : 'Umbral Alto'}</label>
              <input className="form-input" type="number" step="any" value={form[k]} onChange={e => set(k, e.target.value)} required />
            </div>
          ))}
          <div className="form-group">
            <label className="form-label">Descripción</label>
            <input className="form-input" value={form.descripcion} onChange={e => set('descripcion', e.target.value)} />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function MatricesRiesgo() {
  const [matrices, setMatrices] = useState([])
  const [editando, setEditando] = useState(null)
  const [fetchError, setFetchError] = useState(null)

  useEffect(() => {
    listarMatrices()
      .then(res => {
        if (res.success) setMatrices(res.data.matrices)
        else setFetchError(res.error?.message || 'Error al cargar matrices')
      })
      .catch(() => setFetchError('Error de conexión'))
  }, [])

  function handleSaved(updated) {
    setMatrices(prev => prev.map(m => m.id === updated.id ? updated : m))
    setEditando(null)
  }

  return (
    <div className="page">
      <h1 style={{ marginBottom: 24, fontSize: 20 }}>Matrices de Riesgo</h1>
      {fetchError && <div className="alert alert-error">{fetchError}</div>}
      <div className="card" style={{ padding: 0 }}>
        <table className="table">
          <thead>
            <tr><th>Variable</th><th>Umbral Bajo</th><th>Umbral Medio</th><th>Umbral Alto</th><th>Descripción</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            {matrices.map(m => (
              <tr key={m.id}>
                <td style={{ fontWeight: 600 }}>{m.variable}</td>
                <td style={{ color: 'var(--success)' }}>{m.umbralBajo}</td>
                <td style={{ color: 'var(--warning)' }}>{m.umbralMedio}</td>
                <td style={{ color: 'var(--danger)' }}>{m.umbralAlto}</td>
                <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>{m.descripcion}</td>
                <td><button className="btn btn-secondary btn-sm" onClick={() => setEditando(m)}>Editar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editando && <EditModal matriz={editando} onClose={() => setEditando(null)} onSaved={handleSaved} />}
    </div>
  )
}
