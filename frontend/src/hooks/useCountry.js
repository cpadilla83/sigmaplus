// frontend/src/hooks/useCountry.js
import { useContext } from 'react'
import { CountryContext } from '../context/CountryContext'

export function useCountry() {
  return useContext(CountryContext)
}
