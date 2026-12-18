import { useState, type FormEvent } from 'react'
import { LogOut, ShieldCheck } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { BrandLogo } from '../ui/BrandLogo'
import { LoadingOverlay } from '../ui/FullScreenLoader'

interface MfaChallengeScreenProps {
  onVerified: () => void
}

export function MfaChallengeScreen({ onVerified }: MfaChallengeScreenProps) {
  const { signOut } = useAuth()
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const cleanCode = code.replace(/\D/g, '')
    if (cleanCode.length !== 6) {
      setError('Enter the 6-digit code from your authenticator app.')
      return
    }

    setVerifying(true)
    try {
      const { data: factorsData, error: listErr } =
        await supabase.auth.mfa.listFactors()
      if (listErr || !factorsData?.totp?.length) {
        throw new Error(listErr?.message || 'No TOTP factor found.')
      }

      const verifiedFactor = factorsData.totp.find(
        (f) => f.status === 'verified'
      )
      if (!verifiedFactor) {
        throw new Error('No verified TOTP factor found.')
      }

      const { data: challengeData, error: chErr } =
        await supabase.auth.mfa.challenge({ factorId: verifiedFactor.id })
      if (chErr || !challengeData) {
        throw new Error(chErr?.message || 'Unable to initiate 2FA challenge.')
      }

      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: verifiedFactor.id,
        challengeId: challengeData.id,
        code: cleanCode,
      })

      if (verErr) {
        throw new Error('Invalid 6-digit code. Please check your authenticator app and try again.')
      }

      onVerified()
    } catch (err) {
      setError(err instanceof Error ? err.message : '2FA verification failed.')
    } finally {
      setVerifying(false)
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-10">
      <LoadingOverlay open={verifying} message="Verifying 2FA code..." />

      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo size="md" theme="light" to="/" />
          <div className="mt-5 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-xl font-bold text-gray-900">
            Two-Factor Verification
          </h1>
          <p className="mt-1.5 text-sm text-gray-500">
            Enter the 6-digit code from your authenticator app to continue.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="mfa-challenge-code"
              className="mb-1.5 block text-xs font-semibold text-gray-700"
            >
              6-Digit Authenticator Code
            </label>
            <input
              id="mfa-challenge-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full rounded-xl border border-gray-300 px-4 py-3 text-center font-mono text-xl tracking-[0.4em] text-gray-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={verifying || code.length < 6}
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
          >
            Verify &amp; Continue
          </button>
        </form>

        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-gray-200 px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  )
}
