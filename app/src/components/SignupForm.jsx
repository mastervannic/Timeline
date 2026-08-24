import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { signUp } from '../lib/auth'

export default function SignupForm() {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    const { error } = await signUp({ email, password, username })
    if (error) {
      setError(error.message)
    } else {
      navigate('/')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-sm mx-auto mt-16 flex flex-col gap-3 p-6 bg-surface border border-border rounded-lg">
      <h2 className="text-lg font-semibold text-text">Create an account</h2>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Username
        <input type="text" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text" />
      </label>
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Email
        <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text" />
      </label>
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Password
        <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text" />
      </label>
      <button type="submit" className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast font-semibold">
        Sign up
      </button>
      <p className="text-sm text-text-secondary text-center">
        Already have an account?{' '}
        <Link to="/login" className="text-accent hover:underline font-medium">
          Log in
        </Link>
      </p>
    </form>
  )
}
