import { Settings as SettingsIcon } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { BusinessProfileForm } from '../../components/vendor/BusinessProfileForm'
import { NoticeBanner } from '../../components/layout/NoticeBanner'

export function SettingsPage() {
  const { user, profile, refreshProfile } = useAuth()

  if (!user) return null

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
      <NoticeBanner />
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900">
            <SettingsIcon className="h-6 w-6 text-indigo-600" />
            Store &amp; Bank Settings
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Update your business branding, WhatsApp number, and bank account details.
          </p>
        </div>
        {profile && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
              profile.plan_tier === 'pro'
                ? 'bg-indigo-100 text-indigo-700'
                : 'bg-gray-100 text-gray-700'
            }`}
          >
            {profile.plan_tier} Plan
          </span>
        )}
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <BusinessProfileForm
          userId={user.id}
          profile={profile}
          submitLabel="Save Changes"
          onSuccess={async () => {
            await refreshProfile()
          }}
        />
      </div>
    </div>
  )
}
