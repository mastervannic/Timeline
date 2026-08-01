export const ADD_ENTRY = 'ADD_ENTRY'

export function entriesReducer(state, action) {
  switch (action.type) {
    case ADD_ENTRY:
      return [...state, action.payload]
    default:
      return state
  }
}
