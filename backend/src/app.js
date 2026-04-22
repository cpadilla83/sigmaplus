require('dotenv').config()
const express = require('express')
const cookieParser = require('cookie-parser')
const cors = require('cors')
const helmet = require('helmet')

const errorHandler = require('./middleware/errorHandler')
const resolveCountry = require('./middleware/resolveCountry')
const authRouter = require('./routes/auth')
const pevRouter = require('./routes/pev')
const configRouter = require('./routes/config')

const app = express()

app.use(helmet({ contentSecurityPolicy: false }))
const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  ...(process.env.CORS_ORIGIN ? [process.env.CORS_ORIGIN] : []),
]
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin) || /\.railway\.app$/.test(origin)) {
      cb(null, true)
    } else {
      cb(new Error('Not allowed by CORS'))
    }
  },
  credentials: true,
  allowedHeaders: ['Content-Type', 'X-Country'],
}))
app.use(express.json())
app.use(cookieParser())

app.use('/api', resolveCountry)

app.use('/api/auth', authRouter)
app.use('/api/pev', pevRouter)
app.use('/api/config', configRouter)

app.get('/api/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok' }, error: null })
})

app.use(errorHandler)

module.exports = app
