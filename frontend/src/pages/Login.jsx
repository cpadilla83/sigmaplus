// frontend/src/pages/Login.jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { login } from '../api/auth'
import { useAuth } from '../hooks/useAuth'
import { useCountry } from '../hooks/useCountry'

const PAISES = [
  { code: 'EC', nombre: 'Ecuador', bandera: '🇪🇨' },
  { code: 'CL', nombre: 'Chile',   bandera: '🇨🇱' },
]

export default function Login() {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState(null)
  const [loading, setLoading]   = useState(false)
  const [pais, setPais]         = useState(
    localStorage.getItem('sigma_country') || 'EC'
  )

  const { setUser }    = useAuth()
  const { setCountry } = useCountry()
  const navigate       = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true); setError(null)
    setCountry(pais)
    const res = await login(email, password)
    setLoading(false)
    if (res.success) {
      setUser(res.data)
      navigate('/pev')
    } else {
      setError(res.error?.message || 'Credenciales incorrectas')
    }
  }

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight: '100vh',
      background: '#0a0e1a',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Glow background */}
      <div style={{
        position: 'absolute', top: '30%', left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 600, height: 600, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(232,68,10,.12) 0%, rgba(60,182,182,.07) 50%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      <div style={{
        position: 'relative', zIndex: 1,
        width: 400,
        background: 'rgba(255,255,255,.04)',
        border: '1px solid rgba(255,255,255,.08)',
        borderRadius: 16,
        padding: '36px 32px',
        backdropFilter: 'blur(12px)',
      }}>

        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <div style={{
            position: 'relative',
            width: 48, height: 48,
            background: 'linear-gradient(135deg, #e8440a, #b83308)',
            borderRadius: 12,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 26, color: '#fff', fontWeight: 700,
            boxShadow: '0 3px 14px rgba(232,68,10,.45)',
            flexShrink: 0,
          }}>
            Σ
            <span style={{
              position: 'absolute', top: -4, right: -4,
              background: '#3cb6b6', color: '#fff',
              fontSize: 11, fontWeight: 700,
              borderRadius: '50%', width: 16, height: 16,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 1px 4px rgba(60,182,182,.5)',
            }}>+</span>
          </div>
          <div>
            <div style={{ color: '#fff', fontWeight: 800, fontSize: 18, letterSpacing: 1 }}>SIGMA+</div>
            <div style={{ color: 'rgba(255,255,255,.45)', fontSize: 11 }}>Sistema de Gestión de Crédito</div>
          </div>
        </div>

        {/* Selector de país */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ color: 'rgba(255,255,255,.5)', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: .5, marginBottom: 8 }}>País</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {PAISES.map(p => (
              <button
                key={p.code}
                type="button"
                onClick={() => setPais(p.code)}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: pais === p.code
                    ? '1.5px solid #3cb6b6'
                    : '1.5px solid rgba(255,255,255,.1)',
                  background: pais === p.code
                    ? 'rgba(60,182,182,.12)'
                    : 'rgba(255,255,255,.03)',
                  color: pais === p.code ? '#3cb6b6' : 'rgba(255,255,255,.55)',
                  fontWeight: 600, fontSize: 13,
                  cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  transition: 'all .15s',
                }}
              >
                <span style={{ fontSize: 18 }}>{p.bandera}</span>
                {p.nombre}
              </button>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div style={{
            background: 'rgba(239,68,68,.12)',
            border: '1px solid rgba(239,68,68,.3)',
            borderRadius: 8, padding: '10px 12px',
            color: '#fca5a5', fontSize: 13,
            marginBottom: 16,
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', color: 'rgba(255,255,255,.5)', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: .5, marginBottom: 6 }}>
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required autoFocus
              placeholder="usuario@empresa.com"
              style={{
                width: '100%', boxSizing: 'border-box',
                background: 'rgba(255,255,255,.06)',
                border: '1px solid rgba(255,255,255,.12)',
                borderRadius: 8, padding: '10px 12px',
                color: '#fff', fontSize: 14,
                outline: 'none',
              }}
              onFocus={e => e.target.style.borderColor = '#3cb6b6'}
              onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,.12)'}
            />
          </div>

          <div style={{ marginBottom: 24 }}>
            <label style={{ display: 'block', color: 'rgba(255,255,255,.5)', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: .5, marginBottom: 6 }}>
              Contraseña
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              style={{
                width: '100%', boxSizing: 'border-box',
                background: 'rgba(255,255,255,.06)',
                border: '1px solid rgba(255,255,255,.12)',
                borderRadius: 8, padding: '10px 12px',
                color: '#fff', fontSize: 14,
                outline: 'none',
              }}
              onFocus={e => e.target.style.borderColor = '#3cb6b6'}
              onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,.12)'}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              padding: '11px',
              borderRadius: 8,
              border: 'none',
              background: loading
                ? 'rgba(255,255,255,.1)'
                : 'linear-gradient(135deg, #3cb6b6, #e8440a)',
              color: '#fff',
              fontWeight: 700, fontSize: 15,
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              boxShadow: loading ? 'none' : '0 2px 12px rgba(232,68,10,.3)',
              transition: 'opacity .15s',
            }}
          >
            {loading ? <><span className="spinner" style={{ borderTopColor: '#fff' }} /> Ingresando...</> : 'Ingresar →'}
          </button>
        </form>
      </div>
    </div>
  )
}
