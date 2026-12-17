import { createContext } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import type { AppSettings, Profile } from '../types/database'

export interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  appSettings: AppSettings
  loading: boolean
  refreshProfile: () => Promise<Profile | null>
  refreshSettings: () => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)
