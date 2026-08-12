import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, vi } from 'vitest'
import ContactsPanel from './ContactsPanel'
import * as contactsApi from '../lib/contactsApi'

vi.mock('../lib/contactsApi')

function renderPanel(props) {
  return render(
    <MemoryRouter>
      <ContactsPanel currentUserId="u1" isOpen onClose={() => {}} {...props} />
    </MemoryRouter>
  )
}

describe('ContactsPanel', () => {
  it('renders nothing when isOpen is false', () => {
    contactsApi.listContacts.mockResolvedValue([])
    renderPanel({ isOpen: false })
    expect(screen.queryByText('Contacts')).not.toBeInTheDocument()
  })

  it('calls onClose when the close button is clicked', () => {
    contactsApi.listContacts.mockResolvedValue([])
    let closed = false
    renderPanel({ onClose: () => { closed = true } })
    fireEvent.click(screen.getByText('Close'))
    expect(closed).toBe(true)
  })

  it('searches and shows results with an Add button', async () => {
    contactsApi.listContacts.mockResolvedValue([])
    contactsApi.searchUsersByUsername.mockResolvedValue([{ id: 'u2', username: 'bob' }])

    renderPanel()

    fireEvent.change(screen.getByPlaceholderText('Search by username'), { target: { value: 'bob' } })
    fireEvent.click(screen.getByText('Search'))

    await waitFor(() => expect(screen.getByText('bob')).toBeInTheDocument())
    expect(screen.getByText('Add')).toBeInTheDocument()
  })

  it('sends a contact request when Add is clicked', async () => {
    contactsApi.listContacts.mockResolvedValue([])
    contactsApi.searchUsersByUsername.mockResolvedValue([{ id: 'u2', username: 'bob' }])
    contactsApi.sendContactRequest.mockResolvedValue({ error: null })

    renderPanel()
    fireEvent.change(screen.getByPlaceholderText('Search by username'), { target: { value: 'bob' } })
    fireEvent.click(screen.getByText('Search'))
    await waitFor(() => screen.getByText('Add'))
    fireEvent.click(screen.getByText('Add'))

    await waitFor(() => {
      expect(contactsApi.sendContactRequest).toHaveBeenCalledWith({ requesterId: 'u1', addresseeId: 'u2' })
    })
  })

  it('shows a pending incoming request with accept/decline, using the requester username', async () => {
    contactsApi.listContacts.mockResolvedValue([
      {
        id: 'c1',
        status: 'pending',
        requester_id: 'u3',
        addressee_id: 'u1',
        requester: { username: 'charlie' },
        addressee: { username: 'alice' },
      },
    ])

    renderPanel()

    await waitFor(() => expect(screen.getByText('charlie')).toBeInTheDocument())
    expect(screen.getByText('Accept')).toBeInTheDocument()
    expect(screen.getByText('Decline')).toBeInTheDocument()
  })

  it('shows an accepted contact as a link to their timeline', async () => {
    contactsApi.listContacts.mockResolvedValue([
      {
        id: 'c2',
        status: 'accepted',
        requester_id: 'u1',
        addressee_id: 'u4',
        requester: { username: 'alice' },
        addressee: { username: 'jordan_ellis' },
      },
    ])

    renderPanel()

    await waitFor(() => {
      const link = screen.getByText('jordan_ellis')
      expect(link.closest('a')).toHaveAttribute('href', '/u/jordan_ellis')
    })
  })

  it('excludes yourself from search results', async () => {
    contactsApi.listContacts.mockResolvedValue([])
    contactsApi.searchUsersByUsername.mockResolvedValue([
      { id: 'u1', username: 'me' },
      { id: 'u2', username: 'bob' },
    ])

    renderPanel()
    fireEvent.change(screen.getByPlaceholderText('Search by username'), { target: { value: 'e' } })
    fireEvent.click(screen.getByText('Search'))

    await waitFor(() => expect(screen.getByText('bob')).toBeInTheDocument())
    expect(screen.queryByText('me')).not.toBeInTheDocument()
  })

  it('shows an error when sending a contact request fails', async () => {
    contactsApi.listContacts.mockResolvedValue([])
    contactsApi.searchUsersByUsername.mockResolvedValue([{ id: 'u2', username: 'bob' }])
    contactsApi.sendContactRequest.mockResolvedValue({ error: { message: 'Request already sent' } })

    renderPanel()
    fireEvent.change(screen.getByPlaceholderText('Search by username'), { target: { value: 'bob' } })
    fireEvent.click(screen.getByText('Search'))
    await waitFor(() => screen.getByText('Add'))
    fireEvent.click(screen.getByText('Add'))

    await waitFor(() => expect(screen.getByText('Request already sent')).toBeInTheDocument())
  })

  it('shows an error when accepting a request fails', async () => {
    contactsApi.listContacts.mockResolvedValue([
      {
        id: 'c1',
        status: 'pending',
        requester_id: 'u3',
        addressee_id: 'u1',
        requester: { username: 'charlie' },
        addressee: { username: 'alice' },
      },
    ])
    contactsApi.acceptContact.mockResolvedValue({ error: { message: 'Failed to accept' } })

    renderPanel()
    await waitFor(() => screen.getByText('Accept'))
    fireEvent.click(screen.getByText('Accept'))

    await waitFor(() => expect(screen.getByText('Failed to accept')).toBeInTheDocument())
  })

  it('shows an error when declining a request fails', async () => {
    contactsApi.listContacts.mockResolvedValue([
      {
        id: 'c1',
        status: 'pending',
        requester_id: 'u3',
        addressee_id: 'u1',
        requester: { username: 'charlie' },
        addressee: { username: 'alice' },
      },
    ])
    contactsApi.declineContact.mockResolvedValue({ error: { message: 'Failed to decline' } })

    renderPanel()
    await waitFor(() => screen.getByText('Decline'))
    fireEvent.click(screen.getByText('Decline'))

    await waitFor(() => expect(screen.getByText('Failed to decline')).toBeInTheDocument())
  })
})
