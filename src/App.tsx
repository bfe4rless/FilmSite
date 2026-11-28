import { useEffect } from 'react'
import { BrowserRouter, Link, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AppProvider } from './context/AppContext'
import { installNavigationGuard } from './lib/guard'
import { RedirectIfSignedIn, RequireAuth, RequireProfile } from './components/Guards'
import { Navbar } from './components/Navbar'
import { Toaster } from './components/Feedback'
import { AuthPage } from './pages/AuthPage'
import { ProfilesPage } from './pages/ProfilesPage'
import { HomePage } from './pages/HomePage'
import { BrowsePage } from './pages/BrowsePage'
import { TitlePage } from './pages/TitlePage'
import { WatchPage } from './pages/WatchPage'
import { SearchPage } from './pages/SearchPage'
import { MyListPage } from './pages/MyListPage'

function ScrollToTop() {
  const { pathname, search } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname, search])
  return null
}

function Shell() {
  return (
    <>
      <Navbar />
      <Outlet />
      <footer className="border-t border-white/[0.06] px-4 py-8 text-[11px] leading-relaxed text-white/25 md:px-10">
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        <p className="mt-1">
          Playback is delivered by third-party embeds (vidstuck.cc, vidy.st, vidsrc.sh). TroasFilms
          hosts no media files.
        </p>
      </footer>
    </>
  )
}

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-display text-7xl text-white/15">404</p>
      <h1 className="font-display text-3xl text-white">This reel is missing</h1>
      <p className="max-w-sm text-sm text-white/40">
        The page you were looking for is not in the archive.
      </p>
      <Link to="/" className="btn-accent mt-2">
        Back home
      </Link>
    </div>
  )
}

export default function App() {
  useEffect(() => installNavigationGuard(), [])

  return (
    <AppProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route element={<RedirectIfSignedIn />}>
            <Route path="/login" element={<AuthPage mode="signin" />} />
            <Route path="/signup" element={<AuthPage mode="signup" />} />
          </Route>

          <Route element={<RequireAuth />}>
            <Route path="/profiles" element={<ProfilesPage />} />
            <Route element={<RequireProfile />}>
              <Route element={<Shell />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/browse" element={<BrowsePage />} />
                <Route path="/title/:type/:id" element={<TitlePage />} />
                <Route path="/watch/:type/:id" element={<WatchPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/my-list" element={<MyListPage />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
        <Toaster />
      </BrowserRouter>
    </AppProvider>
  )
}
