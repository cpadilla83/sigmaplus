const { Router } = require('express')
const { requireAuth } = require('../middleware/auth')
const { requireRol } = require('../middleware/requireRol')
const {
  crearSolicitud, avanzarPaso2, avanzarPaso3, avanzarPaso4, avanzarPaso5,
  listarSolicitudes, obtenerSolicitud,
} = require('../controllers/pevController')
const { enviarConsentLPDP, verificarConsentLPDP } = require('../controllers/consentController')
const { listarMatrices, actualizarMatriz } = require('../controllers/matricesController')
const { listarListas, agregarLista, eliminarLista } = require('../controllers/listasController')

const router = Router()

// Consent LPDP
router.post('/consent', requireAuth, requireRol('ANALISTA_PEV'), enviarConsentLPDP)
router.get('/consent/:cedula', requireAuth, verificarConsentLPDP)

// Solicitudes — wizard
router.post('/solicitudes', requireAuth, requireRol('ANALISTA_PEV'), crearSolicitud)
router.patch('/solicitudes/:id/paso/2', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso2)
router.patch('/solicitudes/:id/paso/3', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso3)
router.patch('/solicitudes/:id/paso/4', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso4)
router.patch('/solicitudes/:id/paso/5', requireAuth, requireRol('ANALISTA_PEV'), avanzarPaso5)

// Solicitudes — consulta
router.get('/solicitudes', requireAuth, listarSolicitudes)
router.get('/solicitudes/:id', requireAuth, obtenerSolicitud)

// Matrices
router.get('/matrices', requireAuth, listarMatrices)
router.put('/matrices/:id', requireAuth, requireRol('ADMIN'), actualizarMatriz)

// Listas negras
router.get('/listas', requireAuth, listarListas)
router.post('/listas', requireAuth, requireRol('ADMIN'), agregarLista)
router.delete('/listas/:id', requireAuth, requireRol('ADMIN'), eliminarLista)

module.exports = router
