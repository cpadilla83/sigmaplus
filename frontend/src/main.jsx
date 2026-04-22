import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import App from './App'
import { CountryProvider } from './context/CountryContext'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CountryProvider>
      <App />
    </CountryProvider>
  </React.StrictMode>
)
