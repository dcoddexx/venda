import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const PRESENCE_TOPIC = 'venda-vendors-presence'

export function usePresence(userId: string | undefined) {
  const [isOnline, setIsOnline] = useState(false)

  useEffect(() => {
    if (!userId) {
      return
    }

    let active = true
    let channel: ReturnType<typeof supabase.channel> | null = null

    const updateDbOnline = async (online: boolean) => {
      try {
        await supabase
          .from('profiles')
          .update({
            is_online: online,
            last_seen_at: new Date().toISOString(),
          })
          .eq('id', userId)
      } catch {
        // Ignore network errors on presence sync
      }
    }

    const setupPresence = async () => {
      try {
        const existing = supabase
          .getChannels()
          .find((c) => c.topic === `realtime:${PRESENCE_TOPIC}`)

        if (existing) {
          await supabase.removeChannel(existing)
        }

        if (!active) return

        channel = supabase.channel(PRESENCE_TOPIC, {
          config: {
            presence: { key: userId },
          },
        })

        channel
          .on('presence', { event: 'sync' }, () => {
            if (!active || !channel) return
            const state = channel.presenceState()
            const present = Boolean(state[userId] && state[userId].length > 0)
            setIsOnline(present)
          })
          .subscribe(async (status) => {
            if (status === 'SUBSCRIBED' && active && channel) {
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
      } catch (err) {
        console.warn('Presence Realtime subscription error:', err)
      }
    }

    void setupPresence()

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && channel) {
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
      if (channel) {
        void channel.untrack()
        void supabase.removeChannel(channel)
      }
    }
  }, [userId])

  return userId ? isOnline : false
}
