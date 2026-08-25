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
  // Monotonically increasing id of the most recently *issued* fetchProfile
  // call. Only the response whose id still matches when it resolves is
  // allowed to update state — this orders by issuance, not resolution, so
  // it guards against both a superseded user (A signs out, B signs in
  // before A's request resolves) AND two concurrent requests for the SAME
  // user (e.g. the initial session-load fetch is still in flight when
  // refreshProfile() issues a second one after saving a profile change) —
  // a userId-keyed guard can't tell those two same-user requests apart and
  // would let whichever one resolves last win, even if it was issued first.
  const requestIdRef = useRef(0)

  const fetchProfile = useCallback(async (userId) => {
    const requestId = ++requestIdRef.current
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, birthdate')
        .eq('id', userId)
        .single()
      if (requestIdRef.current !== requestId) return // a newer request superseded this one
      if (!error) setProfile(data)
    } catch {
      // Leave whatever profile state we have rather than hang on
      // profileLoading forever if the request throws (e.g. network error).
    } finally {
      if (requestIdRef.current === requestId) setProfileLoading(false)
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
      requestIdRef.current++ // invalidate any in-flight fetch for a previous user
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
