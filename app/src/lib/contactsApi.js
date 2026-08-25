import { supabase } from './supabaseClient'

// Reads throw on error (no sane fallback value to hand back); mutations
// return { error } instead, since callers are typically UI event handlers
// that want to show an inline error without a wrapping try/catch.

export async function searchUsersByUsername(query) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username')
    .ilike('username', `%${query}%`)
    .limit(10)
  if (error) throw error
  return data
}

export async function sendContactRequest({ requesterId, addresseeId }) {
  const { error } = await supabase
    .from('contacts')
    .insert({ requester_id: requesterId, addressee_id: addresseeId, status: 'pending' })
  return { error }
}

export async function listContacts(userId) {
  // Relies on Postgres's auto-generated FK constraint names
  // (contacts_requester_id_fkey / contacts_addressee_id_fkey) matching
  // supabase/schema.sql. If the live DB's constraints were ever renamed
  // (e.g. by a migration tool), PostgREST would drop the embedded
  // username silently rather than erroring — verify against the live
  // database if usernames ever show up missing.
  const { data, error } = await supabase
    .from('contacts')
    .select(
      'id, status, requester_id, addressee_id, requester:profiles!contacts_requester_id_fkey(username), addressee:profiles!contacts_addressee_id_fkey(username)'
    )
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
  if (error) throw error
  return data
}

export async function getProfileByUsername(username) {
  const { data, error } = await supabase.from('profiles').select('id, username, birthdate').eq('username', username).single()
  if (error) throw error
  return data
}

export async function acceptContact(contactId) {
  const { error } = await supabase.from('contacts').update({ status: 'accepted' }).eq('id', contactId)
  return { error }
}

export async function declineContact(contactId) {
  const { error } = await supabase.from('contacts').delete().eq('id', contactId)
  return { error }
}
