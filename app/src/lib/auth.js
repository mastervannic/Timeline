import { supabase } from './supabaseClient'

export async function signUp({ email, password, username }) {
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) return { error }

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
  await supabase.auth.signOut()
}
