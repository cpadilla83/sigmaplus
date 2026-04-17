import { createContext, useState, useEffect } from 'react'
import { me, logout as apiLogout } from '../api/auth'

export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined = loading, null = not logged in

  useEffect(() => {
    me().then(res => {
      setUser(res.success ? res.data : null)
    }).catch(() => setUser(null))
  }, [])

  async function signOut() {
    await apiLogout()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, setUser, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}
