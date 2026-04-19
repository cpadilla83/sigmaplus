import { PEVProvider } from '../context/PEVContext'
import { usePEV } from '../hooks/usePEV'
import WizardShell from '../components/pev/WizardShell'
import Paso1Datos from '../components/pev/Paso1Datos'
import Paso2Validacion from '../components/pev/Paso2Validacion'
import Paso3Enrolamiento from '../components/pev/Paso3Enrolamiento'
import Paso4Verificacion from '../components/pev/Paso4Verificacion'
import Paso5Documentos from '../components/pev/Paso5Documentos'
import Paso6Resultado from '../components/pev/Paso6Resultado'

const COMPONENTES = { 1: Paso1Datos, 2: Paso2Validacion, 3: Paso3Enrolamiento, 4: Paso4Verificacion, 5: Paso5Documentos, 6: Paso6Resultado }

function WizardContent() {
  const { pasoActual } = usePEV()
  const PasoComponent = COMPONENTES[pasoActual]
  return (
    <WizardShell pasoActual={pasoActual}>
      <PasoComponent />
    </WizardShell>
  )
}

export default function NuevaSolicitud() {
  return (
    <PEVProvider>
      <WizardContent />
    </PEVProvider>
  )
}
