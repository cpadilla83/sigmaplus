// backend/src/config/countries.js
const COUNTRIES = {
  EC: {
    code: 'EC',
    nombre: 'Ecuador',
    idDocumento: {
      label: 'Cédula de identidad',
      labelCorto: 'Cédula',
      placeholder: '0000000000',
      hint: '10 dígitos — cédula de identidad ecuatoriana',
      longitud: 10,
      regex: '^\\d{10}$',
    },
    telefono: {
      prefijo: '+593',
      placeholder: '+593 9X XXX XXXX',
    },
    moneda: {
      codigo: 'USD',
      decimales: 2,
      locale: 'es-EC',
    },
    consentimiento: {
      ley: 'LPDP',
      nombreLey: 'Ley Orgánica de Protección de Datos Personales',
      texto: 'Sigma+ solicita su autorización para el tratamiento de datos personales (LPDP). Responda SÍ para aceptar.',
    },
  },

  CL: {
    code: 'CL',
    nombre: 'Chile',
    idDocumento: {
      label: 'RUT',
      labelCorto: 'RUT',
      placeholder: '12345678-9',
      hint: 'Ej: 12345678-9 — RUT chileno',
      longitud: null,
      regex: '^\\d{7,8}-[\\dkK]$',
    },
    telefono: {
      prefijo: '+56',
      placeholder: '+56 9 XXXX XXXX',
    },
    moneda: {
      codigo: 'CLP',
      decimales: 0,
      locale: 'es-CL',
    },
    consentimiento: {
      ley: 'Ley 19.628',
      nombreLey: 'Ley sobre Protección de la Vida Privada',
      texto: 'Sigma+ solicita su autorización para el tratamiento de sus datos personales conforme a la Ley 19.628. Responda SÍ para aceptar.',
    },
  },
}

module.exports = COUNTRIES
