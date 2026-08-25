import { supabase } from './supabaseClient'

export async function signUp({ email, password, username }) {
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) return { error }

  // If this insert fails, the auth user already exists with no profile row
  // (no DB transaction spans both). Fixing that properly needs a
  // handle_new_user trigger on auth.users, not client-side retry logic —
  // tracked as a pre-launch follow-up, not addressed here.
  const { error: profileError } = await supabase
    .from('profiles')
    .insert({ id: data.user.id, username })

  return { error: profileError ?? null }
}

export async function logIn({ email, password }) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  return { error }
}

export async function logOut() {
  const { error } = await supabase.auth.signOut()
  return { error }
}

export async function setBirthdate({ userId, birthdate }) {
  const { error } = await supabase.from('profiles').update({ birthdate }).eq('id', userId)
  return { error }
}
