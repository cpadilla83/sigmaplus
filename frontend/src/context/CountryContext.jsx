// frontend/src/context/CountryContext.jsx
import React, { createContext, useEffect, useState } from 'react'
import { getConfig } from '../api/config'

export const CountryContext = createContext(null)

const EC_DEFAULT = {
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

const CL_DEFAULT = {
  pais: 'CL',
  nombre: 'Chile',
  idDocumento: {
    label: 'RUT',
    labelCorto: 'RUT',
    placeholder: '12345678-9',
    hint: 'Ej: 12345678-9 — RUT chileno',
    longitud: null,
    regex: '^\\d{7,8}-[\\dkK]$',
  },
  telefono: { prefijo: '+56', placeholder: '+56 9 XXXX XXXX' },
  moneda: { codigo: 'CLP', decimales: 0, locale: 'es-CL' },
  consentimiento: { ley: 'Ley 19.628', nombreLey: 'Ley sobre Protección de la Vida Privada' },
}

const DEFAULTS = { EC: EC_DEFAULT, CL: CL_DEFAULT }

function getInitialConfig() {
  const stored = localStorage.getItem('sigma_country') || 'EC'
  return DEFAULTS[stored] || EC_DEFAULT
}

export function CountryProvider({ children }) {
  const [config, setConfig] = useState(getInitialConfig)

  function setCountry(code) {
    localStorage.setItem('sigma_country', code)
    getConfig()
      .then(res => { if (res.success) setConfig(res.data) })
      .catch(() => { setConfig(DEFAULTS[code] || EC_DEFAULT) })
  }

  useEffect(() => {
    getConfig()
      .then(res => { if (res.success) setConfig(res.data) })
      .catch(() => {})
  }, [])

  return (
    <CountryContext.Provider value={{ ...config, setCountry }}>
      {children}
    </CountryContext.Provider>
  )
}
