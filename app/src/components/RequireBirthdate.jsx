import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function RequireBirthdate({ children }) {
  const { profile, profileLoading } = useAuth()
  if (profileLoading) return null
  if (!profile?.birthdate) return <Navigate to="/welcome" replace />
  return children
}
