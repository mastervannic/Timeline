import { MOCK_FRIEND_ID } from './contacts'

// Inline placeholder so seed data has no network dependency (offline dev, tests).
const PLACEHOLDER_PHOTO_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">' +
      '<rect width="400" height="300" fill="#d9d2c5"/>' +
      '<text x="50%" y="50%" font-family="sans-serif" font-size="20" fill="#8a7f6a" text-anchor="middle" dominant-baseline="middle">Biscuit</text>' +
      '</svg>'
  )

export const seedEntries = [
  {
    id: 'seed-1',
    date: '1994-03-12',
    title: 'Born',
    description: 'The beginning of the timeline.',
    media: [],
    milestoneType: 'milestone',
    visibility: 'public',
    sharedWith: [],
    source: 'manual',
    createdAt: '1994-03-12T00:00:00.000Z',
  },
  {
    id: 'seed-2',
    date: '2005-09-01',
    title: 'First day of school',
    description: 'Started primary school, nervous but excited.',
    media: [],
    milestoneType: 'milestone',
    visibility: 'shared',
    sharedWith: [MOCK_FRIEND_ID],
    source: 'manual',
    createdAt: '2005-09-01T00:00:00.000Z',
  },
  {
    id: 'seed-3',
    date: '2012-06-20',
    title: 'A private diary entry',
    description: 'Something only I should see.',
    media: [],
    milestoneType: 'general',
    visibility: 'private',
    sharedWith: [],
    source: 'manual',
    createdAt: '2012-06-20T00:00:00.000Z',
  },
  {
    id: 'seed-4',
    date: '2018-11-05',
    title: 'Graduated university',
    description: 'Four years of work paid off.',
    media: [],
    milestoneType: 'milestone',
    visibility: 'public',
    sharedWith: [],
    source: 'manual',
    createdAt: '2018-11-05T00:00:00.000Z',
  },
  {
    id: 'seed-5',
    date: '2023-07-14',
    title: 'Adopted a cat',
    description: 'Meet Biscuit.',
    media: [{ type: 'image', url: PLACEHOLDER_PHOTO_DATA_URL }],
    milestoneType: 'photo',
    visibility: 'shared',
    sharedWith: [MOCK_FRIEND_ID],
    source: 'manual',
    createdAt: '2023-07-14T00:00:00.000Z',
  },
]
