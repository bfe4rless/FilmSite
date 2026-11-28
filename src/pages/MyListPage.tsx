import { Link } from 'react-router-dom'
import { Bookmark } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { MediaCard } from '../components/MediaCard'

export function MyListPage() {
  const { myList, activeProfile } = useApp()

  return (
    <div className="mx-auto max-w-[1800px] px-4 pb-24 pt-28 md:px-10 md:pt-32">
      <p className="text-[11px] uppercase tracking-[0.28em] text-accent">
        {activeProfile ? `${activeProfile.name}'s list` : 'My list'}
      </p>
      <h1 className="mt-2 font-display text-4xl tracking-tight text-white md:text-5xl">My List</h1>

      {myList.length === 0 ? (
        <div className="mt-24 flex flex-col items-center gap-4 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/30">
            <Bookmark size={22} />
          </span>
          <p className="max-w-sm text-sm text-white/40">
            Nothing saved yet. Use the “My List” button on any title and it will wait here for you.
          </p>
          <Link to="/browse?type=movie" className="btn-accent">
            Browse films
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 md:grid-cols-4 md:gap-x-4 lg:grid-cols-6 xl:grid-cols-7">
          {myList.map((item) => (
            <MediaCard key={`${item.media_type}_${item.id}`} item={item} showMeta />
          ))}
        </div>
      )}
    </div>
  )
}
