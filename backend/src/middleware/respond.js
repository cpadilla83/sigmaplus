function ok(res, data) {
  return res.json({ success: true, data, error: null })
}

function fail(res, status, code, message) {
  return res.status(status).json({
    success: false,
    data: null,
    error: { code, message },
  })
}

module.exports = { ok, fail }
