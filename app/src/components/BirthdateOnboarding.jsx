import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { setBirthdate } from '../lib/auth'
import { createAccountCreatedEntry } from '../lib/entries'

// Slightly longer than the celebration animation's own 2.5s duration, so
// the timeout only ever fires as a fallback once the animation has had
// time to finish on its own.
const CELEBRATION_FALLBACK_MS = 2800

function localTodayString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function calculateAge(birthdateStr) {
  const birth = new Date(`${birthdateStr}T00:00:00`)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  let years = today.getFullYear() - birth.getFullYear()
  let anniversary = new Date(today.getFullYear(), birth.getMonth(), birth.getDate())
  if (today < anniversary) {
    years -= 1
    anniversary = new Date(today.getFullYear() - 1, birth.getMonth(), birth.getDate())
  }

  const msPerDay = 24 * 60 * 60 * 1000
  const days = Math.round((today - anniversary) / msPerDay)
  return { years, days }
}

function celebrationMessage(birthdateStr) {
  const { years, days } = calculateAge(birthdateStr)
  if (days === 0) return `Happy belated birthday! You're ${years} year${years === 1 ? '' : 's'} old today.`
  return `Happy belated birthday! You're ${years} year${years === 1 ? '' : 's'} and ${days} day${days === 1 ? '' : 's'} old.`
}

export default function BirthdateOnboarding() {
  const { session, profile, profileLoading, refreshProfile } = useAuth()
  const [birthdate, setBirthdateValue] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [celebrating, setCelebrating] = useState(false)
  const navigate = useNavigate()
  // Both onAnimationEnd and the fallback timer can fire navigate() — this
  // guards against doing it twice (harmless with react-router, but we don't
  // want to rely on that).
  const navigatedRef = useRef(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const { error: saveError } = await setBirthdate({ userId: session.user.id, birthdate })
      if (saveError) {
        setError(saveError.message)
        return
      }
      const { error: entryError } = await createAccountCreatedEntry({
        ownerId: session.user.id,
        date: localTodayString(),
      }).catch((thrown) => ({ error: thrown }))
      if (entryError) {
        // Best-effort: the birthdate save already succeeded, so a failure
        // here shouldn't block onboarding or be shown as a form error.
        console.error('Failed to create the "Created Timeline Account" entry:', entryError)
      }
      await refreshProfile()
      setCelebrating(true)
    } catch {
      // A thrown error (e.g. network failure) rather than a returned
      // { error } — same recoverable-error treatment either way, so the
      // user isn't stuck on a disabled "Saving…" button with no way out.
      setError('Something went wrong saving your birthdate. Please try again.')
    } finally {
      // Harmless once celebrating is true — the form (and this button)
      // has already unmounted by then.
      setSubmitting(false)
    }
  }

  const goHome = useCallback(() => {
    if (navigatedRef.current) return
    navigatedRef.current = true
    navigate('/')
  }, [navigate])

  // Fallback in case animationend never fires — e.g. a prefers-reduced-motion
  // stylesheet setting `animation: none`, or a backgrounded tab suspending
  // animations. This is the reliable path off the screen; onAnimationEnd is
  // just a (usually faster) best-effort trigger for the same navigation.
  useEffect(() => {
    if (!celebrating) return
    const timer = setTimeout(goHome, CELEBRATION_FALLBACK_MS)
    return () => clearTimeout(timer)
  }, [celebrating, goHome])

  // Checked before both guards below. On the submit path itself this
  // ordering vs. profile?.birthdate is what matters (see that guard's
  // comment) — profileLoading is normally already false by the time
  // celebrating flips true. But it also has to win over profileLoading
  // for a narrower case: a background session/token refresh while this
  // screen is showing re-triggers AuthContext's profile fetch, which
  // would otherwise blank this screen for that window instead of letting
  // the celebration finish.
  if (celebrating) {
    return (
      <div className="max-w-sm mx-auto mt-16 p-6 bg-surface border border-border rounded-lg flex flex-col items-center gap-2 py-10">
        <span
          role="status"
          className="text-4xl animate-birth"
          onAnimationEnd={goHome}
          aria-label="Your timeline begins"
        >
          🎉
        </span>
        <p className="text-sm font-semibold text-text">Your timeline begins!</p>
        <p className="text-sm text-text-secondary text-center">{celebrationMessage(birthdate)}</p>
      </div>
    )
  }

  // Guards against the race on a hard reload/revisit of /welcome: session
  // resolves quickly but the profile fetch may still be in flight, during
  // which `profile` is still null (not because birthdate is actually
  // unset). Render nothing until the fetch settles, same pattern as
  // RequireBirthdate, so an already-onboarded user can't see (and resubmit)
  // the form before the redirect below has the data it needs.
  if (profileLoading) {
    return null
  }

  if (profile?.birthdate) {
    return <Navigate to="/" replace />
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-sm mx-auto mt-16 flex flex-col gap-3 p-6 bg-surface border border-border rounded-lg">
      <h2 className="text-lg font-semibold text-text">Please enter your date of birth to start your timeline</h2>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Date of birth
        <input
          type="date"
          value={birthdate}
          onChange={(e) => setBirthdateValue(e.target.value)}
          max={localTodayString()}
          required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text"
        />
      </label>
      <button
        type="submit"
        disabled={submitting}
        className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {submitting ? 'Saving…' : 'Start my timeline'}
      </button>
    </form>
  )
}
