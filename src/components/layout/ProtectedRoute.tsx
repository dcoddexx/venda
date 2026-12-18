import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import { FullScreenLoader } from '../ui/FullScreenLoader'
import { MfaChallengeScreen } from '../security/MfaChallengeScreen'

function MfaGate({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [checking, setChecking] = useState(Boolean(user))
  const [needsMfa, setNeedsMfa] = useState(false)

  useEffect(() => {
    if (!user) return

    let cancelled = false
    const run = async () => {
      try {
        const { data, error } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
        if (!cancelled) {
          if (!error && data) {
            setNeedsMfa(
              data.nextLevel === 'aal2' && data.currentLevel === 'aal1'
            )
          } else {
            setNeedsMfa(false)
          }
        }
      } catch {
        if (!cancelled) setNeedsMfa(false)
      } finally {
        if (!cancelled) setChecking(false)
      }
    }
    void run()

    return () => {
      cancelled = true
    }
  }, [user])

  if (checking) {
    return <FullScreenLoader message="Checking security status..." />
  }

  if (needsMfa) {
    return (
      <MfaChallengeScreen
        onVerified={() => {
          setNeedsMfa(false)
        }}
      />
    )
  }

  return <>{children}</>
}

export function ProtectedRoute() {
  const { user, profile, loading } = useAuth()

  if (loading || (user && !profile)) {
    return <FullScreenLoader message="Loading your store..." />
  }
  if (!user) return <Navigate to="/login" replace />
  if (profile && !profile.is_onboarded) {
    return (
      <MfaGate>
        <Navigate to="/onboarding" replace />
      </MfaGate>
    )
  }

  return (
    <MfaGate>
      <Outlet />
    </MfaGate>
  )
}

export function OnboardingRoute() {
  const { user, profile, loading } = useAuth()

  if (loading || (user && !profile)) {
    return <FullScreenLoader message="Loading your store..." />
  }
  if (!user) return <Navigate to="/login" replace />
  if (profile?.is_onboarded) return <Navigate to="/dashboard" replace />

  return (
    <MfaGate>
      <Outlet />
    </MfaGate>
  )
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

  return (
    <MfaGate>
      <Outlet />
    </MfaGate>
  )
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
