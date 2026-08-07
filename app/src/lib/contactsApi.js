import { supabase } from './supabaseClient'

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
  const { data, error } = await supabase
    .from('contacts')
    .select(
      'id, status, requester_id, addressee_id, requester:profiles!contacts_requester_id_fkey(username), addressee:profiles!contacts_addressee_id_fkey(username)'
    )
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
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
