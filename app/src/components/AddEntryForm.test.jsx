import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import AddEntryForm from './AddEntryForm'

describe('AddEntryForm', () => {
  it('calls onSubmit with a fully-formed entry when the form is submitted', () => {
    let submitted = null
    render(<AddEntryForm onSubmit={(entry) => { submitted = entry }} onCancel={() => {}} />)

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-05-01' } })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My memory' } })
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Details here' } })
    fireEvent.click(screen.getByText('Save'))

    expect(submitted).toMatchObject({
      date: '2024-05-01',
      title: 'My memory',
      description: 'Details here',
      visibility: 'private',
      milestoneType: 'general',
    })
    expect(submitted.id).toBeTruthy()
    expect(submitted.media).toEqual([])
  })

  it('includes an image entry in media when an image URL is provided', () => {
    let submitted = null
    render(<AddEntryForm onSubmit={(entry) => { submitted = entry }} onCancel={() => {}} />)

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-05-01' } })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My memory' } })
    fireEvent.change(screen.getByLabelText('Image URL'), { target: { value: 'https://example.com/photo.jpg' } })
    fireEvent.click(screen.getByText('Save'))

    expect(submitted.media).toEqual([{ type: 'image', url: 'https://example.com/photo.jpg' }])
  })

  it('shows a contact picker only when visibility is set to shared', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} />)
    expect(screen.queryByLabelText('Share with')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Visibility'), { target: { value: 'shared' } })
    expect(screen.getByLabelText('Share with')).toBeInTheDocument()
  })

  it('calls onCancel when the cancel button is clicked', () => {
    let cancelled = false
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} />)
    fireEvent.click(screen.getByText('Cancel'))
    expect(cancelled).toBe(true)
  })

  it('calls onCancel when the Escape key is pressed', () => {
    let cancelled = false
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(cancelled).toBe(true)
  })

  it('calls onCancel when the backdrop is clicked', () => {
    let cancelled = false
    const { container } = render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} />)
    fireEvent.click(container.firstChild)
    expect(cancelled).toBe(true)
  })

  it('does not call onCancel when the form content itself is clicked', () => {
    let cancelled = false
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} />)
    fireEvent.click(screen.getByText('Add entry'))
    expect(cancelled).toBe(false)
  })
})
