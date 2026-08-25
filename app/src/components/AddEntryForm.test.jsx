import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import AddEntryForm from './AddEntryForm'

const contacts = [{ id: 'friend-1', username: 'jordan' }]

describe('AddEntryForm', () => {
  it('calls onSubmit with a minimal entry when only title and date are filled', () => {
    let submitted = null
    render(<AddEntryForm onSubmit={(entry) => { submitted = entry }} onCancel={() => {}} contacts={contacts} />)

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My memory' } })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-05-01' } })
    fireEvent.click(screen.getByText('Save'))

    expect(submitted).toMatchObject({
      date: '2024-05-01',
      title: 'My memory',
      description: '',
      media: [],
      milestoneType: 'general',
      visibility: 'private',
      sharedWith: [],
    })
    expect(submitted.id).toBeTruthy()
  })

  it('hides the details fields until "+ Add details" is clicked', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} contacts={contacts} />)
    expect(screen.queryByLabelText('Description')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Visibility')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('+ Add details (photo, description, visibility, sharing)'))

    expect(screen.getByLabelText('Description')).toBeInTheDocument()
    expect(screen.getByLabelText('Visibility')).toBeInTheDocument()
  })

  it('includes expanded details in the submitted entry', () => {
    let submitted = null
    render(<AddEntryForm onSubmit={(entry) => { submitted = entry }} onCancel={() => {}} contacts={contacts} />)

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My memory' } })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-05-01' } })
    fireEvent.click(screen.getByText('+ Add details (photo, description, visibility, sharing)'))
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Details here' } })
    fireEvent.change(screen.getByLabelText('Image URL'), { target: { value: 'https://example.com/photo.jpg' } })
    fireEvent.change(screen.getByLabelText('Visibility'), { target: { value: 'public' } })
    fireEvent.click(screen.getByText('Save'))

    expect(submitted).toMatchObject({
      description: 'Details here',
      media: [{ type: 'image', url: 'https://example.com/photo.jpg' }],
      visibility: 'public',
    })
  })

  it('shows a contact picker only when visibility is set to shared, after expanding details', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} contacts={contacts} />)
    fireEvent.click(screen.getByText('+ Add details (photo, description, visibility, sharing)'))
    expect(screen.queryByLabelText('Share with')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Visibility'), { target: { value: 'shared' } })
    expect(screen.getByLabelText('Share with')).toBeInTheDocument()
    expect(screen.getByText('jordan')).toBeInTheDocument()
  })

  it('calls onCancel when the cancel button is clicked', () => {
    let cancelled = false
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} contacts={contacts} />)
    fireEvent.click(screen.getByText('Cancel'))
    expect(cancelled).toBe(true)
  })

  it('shows submitError when provided', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} contacts={contacts} submitError="Something went wrong" />)
    expect(screen.getByText('Something went wrong')).toBeInTheDocument()
  })

  it('calls onCancel when the Escape key is pressed', () => {
    let cancelled = false
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} contacts={contacts} />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(cancelled).toBe(true)
  })

  it('calls onCancel when the backdrop is clicked', () => {
    let cancelled = false
    const { container } = render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} contacts={contacts} />)
    fireEvent.click(container.firstChild)
    expect(cancelled).toBe(true)
  })

  it('sets the date input min to minDate when provided', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} contacts={contacts} minDate="1994-03-12" />)
    expect(screen.getByLabelText('Date')).toHaveAttribute('min', '1994-03-12')
  })

  it('leaves the date input unbounded when minDate is not provided', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} contacts={contacts} />)
    expect(screen.getByLabelText('Date')).not.toHaveAttribute('min')
  })

  it('does not call onCancel when the form content itself is clicked', () => {
    let cancelled = false
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} contacts={contacts} />)
    fireEvent.click(screen.getByText('Add entry'))
    expect(cancelled).toBe(false)
  })
})
