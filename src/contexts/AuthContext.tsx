import {
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { AppSettings, Profile } from '../types/database'
import { AuthContext } from './auth-context'

const DEFAULT_SETTINGS: AppSettings = {
  id: 1,
  vat_rate: 7.5,
  free_invoice_limit: 5,
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)

  const fetchProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      console.error('Error fetching profile:', error.message)
      return null
    }
    const typed = (data as Profile | null) ?? null
    setProfile(typed)
    return typed
  }, [])

  const refreshSettings = useCallback(async () => {
    const { data, error } = await supabase
      .from('app_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle()

    if (!error && data) {
      const row = data as Record<string, unknown>
      setAppSettings({
        id: Number(row.id ?? 1),
        vat_rate: Number(row.vat_rate ?? 7.5),
        free_invoice_limit: Number(row.free_invoice_limit ?? 5),
        pro_monthly_price_ngn: Number(row.pro_monthly_price_ngn ?? 2400),
        pro_annual_price_ngn: Number(row.pro_annual_price_ngn ?? 24000),
        pro_one_time_pass_price_ngn: Number(row.pro_one_time_pass_price_ngn ?? 2400),
        paystack_monthly_plan_code:
          (row.paystack_monthly_plan_code as string | null) ?? null,
        paystack_annual_plan_code:
          (row.paystack_annual_plan_code as string | null) ?? null,
      })
    }
  }, [])

  const userId = user?.id

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (!userId) return null
    return fetchProfile(userId)
  }, [userId, fetchProfile])

  useEffect(() => {
    let mounted = true

    const init = async () => {
      try {
        const [{ data: sessionData }] = await Promise.all([
          supabase.auth.getSession(),
          refreshSettings(),
        ])

        if (!mounted) return

        const activeSession = sessionData.session
        setSession(activeSession)
        setUser(activeSession?.user ?? null)

        if (activeSession?.user) {
          await fetchProfile(activeSession.user.id)
        } else {
          setProfile(null)
        }
      } finally {
        if (mounted) setLoading(false)
      }
    }

    void init()

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession)
        setUser(nextSession?.user ?? null)
        if (nextSession?.user) {
          setProfileLoading(true)
          void fetchProfile(nextSession.user.id).finally(() => {
            if (mounted) setProfileLoading(false)
          })
        } else {
          setProfile(null)
          setProfileLoading(false)
        }
      }
    )

    return () => {
      mounted = false
      authListener.subscription.unsubscribe()
    }
  }, [fetchProfile, refreshSettings])

  const signOut = useCallback(async () => {
    if (userId) {
      await supabase
        .from('profiles')
        .update({ is_online: false, last_seen_at: new Date().toISOString() })
        .eq('id', userId)
    }
    await supabase.auth.signOut()
    setSession(null)
    setUser(null)
    setProfile(null)
  }, [userId])

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        appSettings,
        loading: loading || profileLoading,
        refreshProfile,
        refreshSettings,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
