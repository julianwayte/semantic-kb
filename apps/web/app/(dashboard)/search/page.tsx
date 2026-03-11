import { SearchPlayground } from '@/components/search-playground'

export default function SearchPage() {
  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Search Playground</h1>
        <p className="text-gray-500 text-sm mt-1">
          Test semantic search and AI-synthesized answers over your documentation.
        </p>
      </div>
      <SearchPlayground />
    </div>
  )
}
