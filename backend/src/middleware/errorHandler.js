function errorHandler(err, req, res, _next) {
  console.error(err)
  res.status(500).json({
    success: false,
    data: null,
    error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' },
  })
}

module.exports = errorHandler
