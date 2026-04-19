const PASOS = [
  { n: 1, label: 'Datos' },
  { n: 2, label: 'Validación' },
  { n: 3, label: 'Biometría' },
  { n: 4, label: 'Verificación' },
  { n: 5, label: 'Documentos' },
  { n: 6, label: 'Activación' },
]

export default function WizardShell({ pasoActual, children }) {
  return (
    <div className="pev-layout">
      <aside className="pev-sidebar">
        <div className="pev-logo">sigma<span>+</span></div>
        <nav className="stepper">
          {PASOS.map(({ n, label }) => {
            const done = n < pasoActual
            const cur = n === pasoActual
            const dotClass = done ? 'stepper-dot-done' : cur ? 'stepper-dot-cur' : 'stepper-dot-pend'
            const nameClass = done ? 'stepper-name-done' : cur ? 'stepper-name-cur' : 'stepper-name-pend'
            return (
              <div key={n} className="stepper-step">
                <div className={`stepper-dot ${dotClass}`}>{done ? '✓' : n}</div>
                <div className="stepper-label">
                  <div className="stepper-num">Paso {n}</div>
                  <div className={`stepper-name ${nameClass}`}>{label}</div>
                </div>
              </div>
            )
          })}
        </nav>
      </aside>
      <main className="pev-main">
        {children}
      </main>
    </div>
  )
}
