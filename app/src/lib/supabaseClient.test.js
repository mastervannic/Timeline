import { describe, it, expect } from 'vitest'
import { supabase } from './supabaseClient'

describe('supabaseClient', () => {
  it('exports a configured Supabase client', () => {
    expect(supabase).toBeTruthy()
    expect(typeof supabase.from).toBe('function')
    expect(typeof supabase.auth.signUp).toBe('function')
  })
})
