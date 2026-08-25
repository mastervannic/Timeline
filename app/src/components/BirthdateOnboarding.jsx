import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { setBirthdate } from '../lib/auth'

export default function BirthdateOnboarding() {
  const { session, refreshProfile } = useAuth()
  const [birthdate, setBirthdateValue] = useState('')
  const [error, setError] = useState(null)
  const [celebrating, setCelebrating] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    const { error } = await setBirthdate({ userId: session.user.id, birthdate })
    if (error) {
      setError(error.message)
      return
    }
    await refreshProfile()
    setCelebrating(true)
  }

  if (celebrating) {
    return (
      <div className="max-w-sm mx-auto mt-16 p-6 bg-surface border border-border rounded-lg flex flex-col items-center gap-2 py-10">
        <span
          role="status"
          className="text-4xl animate-birth"
          onAnimationEnd={() => navigate('/')}
          aria-label="Your timeline begins"
        >
          🎉
        </span>
        <p className="text-sm font-semibold text-text">Your timeline begins!</p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-sm mx-auto mt-16 flex flex-col gap-3 p-6 bg-surface border border-border rounded-lg">
      <h2 className="text-lg font-semibold text-text">Please enter your date of birth to start your timeline</h2>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Date of birth
        <input
          type="date"
          aria-label="Date of birth"
          value={birthdate}
          onChange={(e) => setBirthdateValue(e.target.value)}
          max={new Date().toISOString().slice(0, 10)}
          required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text"
        />
      </label>
      <button type="submit" className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast font-semibold">
        Start my timeline
      </button>
    </form>
  )
}
