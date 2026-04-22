import { createContext, useState } from 'react'
import { crearSolicitud as apiCrear, avanzarPaso as apiAvanzar, consentLPDP as apiConsent, pollConsent as apiPollConsent } from '../api/pev'

export const PEVContext = createContext(null)

export function PEVProvider({ children }) {
  const [solicitudId, setSolicitudId] = useState(null)
  const [tipoCredito, setTipoCredito] = useState(null)
  const [pasoActual, setPasoActual] = useState(1)
  const [resultados, setResultados] = useState({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Consent state
  const [consentCompleto, setConsentCompleto] = useState(false)
  const [clienteData, setClienteData] = useState(null) // { nombres, cedula, celular, email }

  async function enviarConsent(datos) {
    setLoading(true); setError(null)
    try {
      const res = await apiConsent(datos)
      if (!res.success) { setError(res.error?.message || 'Error'); return false }
      setClienteData({ nombres: res.data.clienteNombres, cedula: datos.cedula, celular: datos.celular, email: datos.email })
      return res.data.token
    } catch (e) {
      setError(e.message || 'Error de conexión')
      return false
    } finally {
      setLoading(false)
    }
  }

  async function verificarConsent(cedula) {
    try {
      const res = await apiPollConsent(cedula)
      return res.success && res.data.aceptado
    } catch {
      return false
    }
  }

  function completarConsent() {
    setConsentCompleto(true)
  }

  async function avanzarPaso1(datos) {
    setLoading(true); setError(null)
    try {
      const res = await apiCrear(datos)
      if (!res.success) { setError(res.error?.message || 'Error'); return false }
      setSolicitudId(res.data.solicitud.id)
      setTipoCredito(res.data.solicitud.tipoCredito)
      setResultados(prev => ({ ...prev, 1: res.data }))
      setPasoActual(2)
      return true
    } catch (e) {
      setError(e.message || 'Error de conexión')
      return false
    } finally {
      setLoading(false)
    }
  }

  async function avanzarPaso(n, datos = {}) {
    setLoading(true); setError(null)
    try {
      const res = await apiAvanzar(solicitudId, n, datos)
      if (!res.success) { setError(res.error?.message || 'Error'); return false }
      setResultados(prev => ({ ...prev, [n]: res.data }))
      return true
    } catch (e) {
      setError(e.message || 'Error de conexión')
      return false
    } finally {
      setLoading(false)
    }
  }

  function siguientePaso() { setError(null); setPasoActual(p => p + 1) }
  function retroceder() { if (pasoActual > 1) { setError(null); setPasoActual(p => p - 1) } }

  function reset() {
    setSolicitudId(null); setTipoCredito(null); setPasoActual(1); setResultados({})
    setError(null); setConsentCompleto(false); setClienteData(null)
  }

  return (
    <PEVContext.Provider value={{
      solicitudId, tipoCredito, pasoActual, resultados, loading, error,
      consentCompleto, clienteData,
      enviarConsent, verificarConsent, completarConsent,
      avanzarPaso1, avanzarPaso, siguientePaso, retroceder, reset,
    }}>
      {children}
    </PEVContext.Provider>
  )
}
