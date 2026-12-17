import { useNavigate } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { BusinessProfileForm } from '../../components/vendor/BusinessProfileForm'

export function OnboardingPage() {
  const { user, profile, refreshProfile } = useAuth()
  const navigate = useNavigate()

  if (!user) return null

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <Sparkles className="h-3.5 w-3.5" />
            Step 1 of 1 — Store Setup
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-gray-900">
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
