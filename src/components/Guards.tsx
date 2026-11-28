import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { Spinner } from './Feedback'

export function RequireAuth() {
  const { ready, user } = useApp()
  const location = useLocation()

  if (!ready) return <Spinner label="Opening" />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  return <Outlet />
}

export function RequireProfile() {
  const { ready, profilesReady, activeProfile } = useApp()
  if (!ready || !profilesReady) return <Spinner label="Opening" />
  if (!activeProfile) return <Navigate to="/profiles" replace />
  return <Outlet />
}

export function RedirectIfSignedIn() {
  const { ready, profilesReady, user, activeProfile } = useApp()
  if (!ready) return <Spinner label="Opening" />
  if (!user) return <Outlet />
  if (!profilesReady) return <Spinner label="Opening" />
  return <Navigate to={activeProfile ? '/' : '/profiles'} replace />
}
