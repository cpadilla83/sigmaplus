const { Router } = require('express')
const { login, me, logout } = require('../controllers/authController')
const { requireAuth } = require('../middleware/auth')

const router = Router()

router.post('/login', login)
router.get('/me', requireAuth, me)
router.post('/logout', logout)

module.exports = router
