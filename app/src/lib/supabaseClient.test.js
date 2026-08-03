import { describe, it, expect } from 'vitest'
import { supabase } from './supabaseClient'

describe('supabaseClient', () => {
  it('exports a configured Supabase client', () => {
    expect(supabase).toBeTruthy()
    expect(typeof supabase.from).toBe('function')
    expect(typeof supabase.auth.signUp).toBe('function')
  })

  it('throws a descriptive error when env vars are missing', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '')
    vi.resetModules()

    await expect(import('./supabaseClient')).rejects.toThrow(
      /Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY/
    )

    vi.unstubAllEnvs()
    vi.resetModules()
  })
})
