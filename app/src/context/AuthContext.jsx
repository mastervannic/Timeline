import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'

// `loading` is true until the first getSession() resolves (or fails);
// consumers (e.g. ProtectedRoute) must not gate on `session` before
// `loading` is false, or a logged-in user can briefly appear logged out.
// Same discipline applies to `profileLoading` vs `profile`, one level down.
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(true)
  // Tracks whose profile fetch is currently "current," so that a slow
  // response for a superseded user (e.g. user A signs out and user B signs
  // in before A's request resolves) can't clobber a newer user's profile.
  const activeUserRef = useRef(null)

  const fetchProfile = useCallback(async (userId) => {
    activeUserRef.current = userId
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, birthdate')
        .eq('id', userId)
        .single()
      if (activeUserRef.current !== userId) return // a newer request superseded this one
      if (!error) setProfile(data)
    } catch {
      // Leave whatever profile state we have rather than hang on
      // profileLoading forever if the request throws (e.g. network error).
    } finally {
      if (activeUserRef.current === userId) setProfileLoading(false)
    }
  }, [])

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(data.session)
      })
      .catch(() => {
        // Leave session as logged-out rather than hanging on loading forever.
      })
      .finally(() => setLoading(false))

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (loading) return
    if (!session?.user?.id) {
      activeUserRef.current = null // discard any in-flight fetch for a previous user
      setProfile(null)
      setProfileLoading(false)
      return
    }
    setProfileLoading(true)
    fetchProfile(session.user.id)
  }, [session, loading, fetchProfile])

  const refreshProfile = useCallback(() => {
    if (!session?.user?.id) return
    setProfileLoading(true)
    return fetchProfile(session.user.id)
  }, [session, fetchProfile])

  return (
    <AuthContext.Provider value={{ session, loading, profile, profileLoading, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
