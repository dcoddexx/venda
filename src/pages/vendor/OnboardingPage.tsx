import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { BusinessProfileForm } from '../../components/vendor/BusinessProfileForm'
import { BrandLogo } from '../../components/ui/BrandLogo'

export function OnboardingPage() {
  const { user, profile, refreshProfile } = useAuth()
  const navigate = useNavigate()

  if (!user) return null

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <div className="mb-4 flex items-center justify-between">
            <BrandLogo size="sm" theme="light" to="/" />
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Step 1 of 1 - Store Setup
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900">
            Set up your Venda store
          </h1>
          <p className="mt-1.5 text-sm text-gray-500">
            Add your business name, WhatsApp contact, and payout bank details so customers can pay you directly.
          </p>
        </div>

        <BusinessProfileForm
          userId={user.id}
          profile={profile}
          submitLabel="Complete Setup & Go to Dashboard"
          loadingMessage="Setting up your store..."
          onSuccess={async () => {
            await refreshProfile()
            navigate('/dashboard', { replace: true })
          }}
        />
      </div>
    </div>
  )
}
