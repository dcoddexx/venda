import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export function usePresence(userId: string | undefined) {
  const [isOnline, setIsOnline] = useState(false)

  useEffect(() => {
    if (!userId) {
      return
    }

    let active = true

    const updateDbOnline = async (online: boolean) => {
      await supabase
        .from('profiles')
        .update({
          is_online: online,
          last_seen_at: new Date().toISOString(),
        })
        .eq('id', userId)
    }

    const channel = supabase.channel('venda-vendors-presence', {
      config: {
        presence: { key: userId },
      },
    })

    channel
      .on('presence', { event: 'sync' }, () => {
        if (!active) return
        const state = channel.presenceState()
        const present = Boolean(state[userId] && state[userId].length > 0)
        setIsOnline(present)
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            user_id: userId,
            online_at: new Date().toISOString(),
          })
          if (active) {
            setIsOnline(true)
            void updateDbOnline(true)
          }
        }
      })

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void channel.track({
          user_id: userId,
          online_at: new Date().toISOString(),
        })
        void updateDbOnline(true)
      }
    }

    const handleBeforeUnload = () => {
      void updateDbOnline(false)
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      active = false
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      void updateDbOnline(false)
      void channel.untrack()
      void supabase.removeChannel(channel)
    }
  }, [userId])

  return userId ? isOnline : false
}
