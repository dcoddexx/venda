import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { FullScreenLoader } from '../ui/FullScreenLoader'

export function ProtectedRoute() {
  const { user, profile, loading } = useAuth()

  if (loading || (user && !profile)) {
    return <FullScreenLoader message="Loading your store..." />
  }
  if (!user) return <Navigate to="/login" replace />
  if (profile && !profile.is_onboarded) {
    return <Navigate to="/onboarding" replace />
  }

  return <Outlet />
}

export function OnboardingRoute() {
  const { user, profile, loading } = useAuth()

  if (loading || (user && !profile)) {
    return <FullScreenLoader message="Loading your store..." />
  }
  if (!user) return <Navigate to="/login" replace />
  if (profile?.is_onboarded) return <Navigate to="/dashboard" replace />

  return <Outlet />
}

export function AdminRoute() {
  const { user, profile, loading } = useAuth()

  if (loading || (user && !profile)) {
    return <FullScreenLoader message="Verifying admin access..." />
  }
  if (!user) return <Navigate to="/login" replace />
  if (profile && !profile.is_onboarded) {
    return <Navigate to="/onboarding" replace />
  }
  if (profile?.role !== 'admin') {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}

export function GuestRoute() {
  const { user, profile, loading } = useAuth()

  if (loading || (user && !profile)) {
    return <FullScreenLoader message="Loading Venda..." />
  }
  if (user) {
    if (profile && !profile.is_onboarded) {
      return <Navigate to="/onboarding" replace />
    }
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}
