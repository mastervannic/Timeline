export default function EntryDetail({ entry, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg max-w-lg w-full p-6">
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-lg font-semibold">{entry.title}</h2>
            <p className="text-sm text-gray-500">{entry.date}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            Close
          </button>
        </div>
        <p className="mt-4 text-gray-700">{entry.description}</p>
      </div>
    </div>
  )
}
