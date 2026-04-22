import { useNavigate } from 'react-router-dom'
import { PEVProvider } from '../context/PEVContext'
import { usePEV } from '../hooks/usePEV'
import ModalLPDP from '../components/pev/ModalLPDP'
import WizardShell from '../components/pev/WizardShell'
import Paso1Datos from '../components/pev/Paso1Datos'
import Paso2Validacion from '../components/pev/Paso2Validacion'
import Paso3Enrolamiento from '../components/pev/Paso3Enrolamiento'
import Paso4Verificacion from '../components/pev/Paso4Verificacion'
import Paso5Resultado from '../components/pev/Paso5Resultado'

const COMPONENTES = { 1: Paso1Datos, 2: Paso2Validacion, 3: Paso3Enrolamiento, 4: Paso4Verificacion, 5: Paso5Resultado }

function WizardContent() {
  const { pasoActual, consentCompleto, reset } = usePEV()
  const navigate = useNavigate()

  function handleClose() { reset(); navigate('/pev') }

  if (!consentCompleto) {
    return <ModalLPDP onClose={handleClose} />
  }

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
