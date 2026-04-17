import { useContext } from 'react'
import { PEVContext } from '../context/PEVContext'

export function usePEV() {
  return useContext(PEVContext)
}
