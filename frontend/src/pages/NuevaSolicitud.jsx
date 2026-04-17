import { PEVProvider } from '../context/PEVContext'
import { usePEV } from '../hooks/usePEV'
import WizardShell from '../components/pev/WizardShell'
import Paso1Datos from '../components/pev/Paso1Datos'
import Paso2Validacion from '../components/pev/Paso2Validacion'
import Paso3Enrolamiento from '../components/pev/Paso3Enrolamiento'
import Paso4Verificacion from '../components/pev/Paso4Verificacion'
import Paso5Resultado from '../components/pev/Paso5Resultado'

const COMPONENTES = { 1: Paso1Datos, 2: Paso2Validacion, 3: Paso3Enrolamiento, 4: Paso4Verificacion, 5: Paso5Resultado }

function WizardContent() {
  const { pasoActual } = usePEV()
  const PasoComponent = COMPONENTES[pasoActual]
  return (
    <div className="page" style={{ maxWidth: 640 }}>
      <h1 style={{ marginBottom: 24, fontSize: 20 }}>Nueva Solicitud PEV</h1>
      <WizardShell pasoActual={pasoActual}>
        <PasoComponent />
      </WizardShell>
    </div>
  )
}

export default function NuevaSolicitud() {
  return (
    <PEVProvider>
      <WizardContent />
    </PEVProvider>
  )
}
