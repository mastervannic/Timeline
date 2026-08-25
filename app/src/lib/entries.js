import { supabase } from './supabaseClient'

export async function createAccountCreatedEntry({ ownerId, date }) {
  const { error } = await supabase.from('entries').insert({
    owner_id: ownerId,
    date,
    title: 'Created Timeline Account',
    description: 'The day I started my Timeline.',
    milestone_type: 'milestone',
    visibility: 'private',
    shared_with: [],
    source: 'system',
  })
  return { error }
}
