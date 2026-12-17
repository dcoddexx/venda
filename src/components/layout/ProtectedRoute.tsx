import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

function FullPageLoader() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
        <p className="text-sm font-medium text-gray-500">Loading Venda...</p>
      </div>
    </div>
  )
}

export function ProtectedRoute() {
  const { user, profile, loading } = useAuth()

  if (loading || (user && !profile)) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace />
  if (profile && !profile.is_onboarded) {
    return <Navigate to="/onboarding" replace />
  }

  return <Outlet />
}

export function OnboardingRoute() {
  const { user, profile, loading } = useAuth()

  if (loading || (user && !profile)) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace />
  if (profile?.is_onboarded) return <Navigate to="/dashboard" replace />

  return <Outlet />
}

export function AdminRoute() {
  const { user, profile, loading } = useAuth()

  if (loading || (user && !profile)) return <FullPageLoader />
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

  if (loading || (user && !profile)) return <FullPageLoader />
  if (user) {
    if (profile && !profile.is_onboarded) {
      return <Navigate to="/onboarding" replace />
    }
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}
