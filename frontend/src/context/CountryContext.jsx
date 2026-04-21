// frontend/src/context/CountryContext.jsx
import { createContext, useEffect, useState } from 'react'
import { getConfig } from '../api/config'

export const CountryContext = createContext(null)

const DEFAULT_CONFIG = {
  pais: 'EC',
  nombre: 'Ecuador',
  idDocumento: {
    label: 'Cédula de identidad',
    labelCorto: 'Cédula',
    placeholder: '0000000000',
    hint: '10 dígitos — cédula de identidad ecuatoriana',
    longitud: 10,
    regex: '^\\d{10}$',
  },
  telefono: { prefijo: '+593', placeholder: '+593 9X XXX XXXX' },
  moneda: { codigo: 'USD', decimales: 2, locale: 'es-EC' },
  consentimiento: { ley: 'LPDP', nombreLey: 'Ley Orgánica de Protección de Datos Personales' },
}

export function CountryProvider({ children }) {
  const [config, setConfig] = useState(DEFAULT_CONFIG)

  useEffect(() => {
    getConfig()
      .then(res => { if (res.success) setConfig(res.data) })
      .catch(() => {})
  }, [])

  return (
    <CountryContext.Provider value={config}>
      {children}
    </CountryContext.Provider>
  )
}
