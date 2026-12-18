import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Check, CheckCircle2, Copy, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { LoadingOverlay } from '../ui/FullScreenLoader'

interface TotpFactor {
  id: string
  friendly_name?: string
  status: string
  created_at: string
}

export function MfaSecurityCard() {
  const [factors, setFactors] = useState<TotpFactor[]>([])
  const [loadingFactors, setLoadingFactors] = useState(true)

  // Enrollment state
  const [enrolling, setEnrolling] = useState(false)
  const [pendingFactorId, setPendingFactorId] = useState<string | null>(null)
  const [qrCodeSvg, setQrCodeSvg] = useState<string | null>(null)
  const [totpSecret, setTotpSecret] = useState<string | null>(null)
  const [copiedSecret, setCopiedSecret] = useState(false)
  const [verifyCode, setVerifyCode] = useState('')
  const [busyMsg, setBusyMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Unenroll confirmation
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)

  const loadFactors = useCallback(async () => {
    setLoadingFactors(true)
    try {
      const { data, error: listErr } = await supabase.auth.mfa.listFactors()
      if (!listErr && data) {
        const totp = (data.totp ?? []) as TotpFactor[]
        setFactors(totp.filter((f) => f.status === 'verified'))
      }
    } finally {
      setLoadingFactors(false)
    }
  }, [])

  useEffect(() => {
    const run = async () => {
      await loadFactors()
    }
    void run()
  }, [loadFactors])

  const handleStartEnroll = async () => {
    setError(null)
    setSuccess(null)
    setBusyMsg('Preparing 2FA setup...')
    try {
      // Clean up any dangling unverified factor before starting fresh
      const { data: existing } = await supabase.auth.mfa.listFactors()
      const unverified = ((existing?.totp ?? []) as TotpFactor[]).filter(
        (f) => f.status !== 'verified'
      )
      for (const f of unverified) {
        await supabase.auth.mfa.unenroll({ factorId: f.id })
      }

      const { data, error: enrollErr } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Venda Authenticator',
      })

      if (enrollErr || !data) {
        throw new Error(enrollErr?.message || 'Unable to start 2FA setup.')
      }

      setPendingFactorId(data.id)
      setQrCodeSvg(data.totp.qr_code)
      setTotpSecret(data.totp.secret)
      setVerifyCode('')
      setEnrolling(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start 2FA enrollment.')
    } finally {
      setBusyMsg(null)
    }
  }

  const handleCancelEnroll = async () => {
    if (pendingFactorId) {
      await supabase.auth.mfa.unenroll({ factorId: pendingFactorId }).catch(() => null)
    }
    setEnrolling(false)
    setPendingFactorId(null)
    setQrCodeSvg(null)
    setTotpSecret(null)
    setVerifyCode('')
  }

  const handleVerifyEnroll = async (e: FormEvent) => {
    e.preventDefault()
    if (!pendingFactorId) return
    setError(null)
    const cleanCode = verifyCode.replace(/\D/g, '')
    if (cleanCode.length !== 6) {
      setError('Please enter the 6-digit code from your authenticator app.')
      return
    }

    setBusyMsg('Verifying 2FA code...')
    try {
      const { data: challengeData, error: chErr } =
        await supabase.auth.mfa.challenge({ factorId: pendingFactorId })

      if (chErr || !challengeData) {
        throw new Error(chErr?.message || 'Unable to create MFA challenge.')
      }

      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: pendingFactorId,
        challengeId: challengeData.id,
        code: cleanCode,
      })

      if (verErr) {
        throw new Error(verErr.message || 'Invalid verification code.')
      }

      setEnrolling(false)
      setPendingFactorId(null)
      setQrCodeSvg(null)
      setTotpSecret(null)
      setVerifyCode('')
      setSuccess('Two-factor authentication is now enabled on your account.')
      await loadFactors()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.')
    } finally {
      setBusyMsg(null)
    }
  }

  const handleUnenroll = async (factorId: string) => {
    setError(null)
    setSuccess(null)
    setBusyMsg('Disabling 2FA...')
    try {
      const { error: unErr } = await supabase.auth.mfa.unenroll({ factorId })
      if (unErr) {
        throw new Error(unErr.message)
      }
      // Refresh session immediately so JWT downgrades from aal2 to aal1 cleanly
      await supabase.auth.refreshSession()
      setConfirmRemoveId(null)
      setSuccess('Two-factor authentication has been disabled.')
      await loadFactors()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disable 2FA.')
    } finally {
      setBusyMsg(null)
    }
  }

  const handleCopySecret = async () => {
    if (!totpSecret) return
    try {
      await navigator.clipboard.writeText(totpSecret)
      setCopiedSecret(true)
      setTimeout(() => setCopiedSecret(false), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  const isEnabled = factors.length > 0

  return (
    <div
      data-testid="mfa-security-card"
      className="mt-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-7"
    >
      <LoadingOverlay open={busyMsg !== null} message={busyMsg ?? 'Processing...'} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
              isEnabled
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-gray-100 text-gray-600'
            }`}
          >
            {isEnabled ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <ShieldAlert className="h-5 w-5" />
            )}
          </div>
          <div>
            <h2 className="text-base font-bold text-gray-900">
              Security &amp; Two-Factor Authentication
            </h2>
            <p className="text-xs text-gray-500">
              Protect your store and payout bank settings with an authenticator app
            </p>
          </div>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            isEnabled
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-gray-100 text-gray-600'
          }`}
        >
          {loadingFactors ? 'Checking...' : isEnabled ? 'Enabled' : 'Not enabled'}
        </span>
      </div>

      {success && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          {success}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {enrolling ? (
        <form onSubmit={handleVerifyEnroll} className="mt-5 space-y-4">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <p className="text-xs font-semibold text-gray-800">
              1. Scan this QR code with Google Authenticator, Authy, or 1Password:
            </p>
            {qrCodeSvg && (
              <div className="mt-3 flex justify-center">
                <img
                  src={qrCodeSvg}
                  alt="Venda 2FA QR code"
                  className="h-44 w-44 rounded-xl border border-gray-200 bg-white p-2"
                />
              </div>
            )}

            {totpSecret && (
              <div className="mt-3">
                <p className="text-[11px] text-gray-500">
                  Or enter this setup key manually:
                </p>
                <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2">
                  <code className="truncate font-mono text-xs text-gray-800">
                    {totpSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopySecret()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                  >
                    {copiedSecret ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="mfa-enroll-code"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              2. Enter the 6-digit verification code *
            </label>
            <input
              id="mfa-enroll-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 font-mono text-base tracking-[0.3em] text-gray-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Verify &amp; Enable 2FA
            </button>
            <button
              type="button"
              onClick={() => void handleCancelEnroll()}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : isEnabled ? (
        <div className="mt-4 space-y-3">
          {factors.map((factor) => (
            <div
              key={factor.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3"
            >
              <div>
                <p className="text-xs font-bold text-gray-900">
                  {factor.friendly_name || 'Authenticator App'}
                </p>
                <p className="text-[11px] text-gray-500">Status: Verified</p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmRemoveId(factor.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Disable 2FA
              </button>
            </div>
          ))}

          {confirmRemoveId && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
              <p className="font-semibold">
                Are you sure you want to disable two-factor authentication?
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleUnenroll(confirmRemoveId)}
                  className="rounded-lg bg-red-600 px-3.5 py-1.5 font-semibold text-white hover:bg-red-700"
                >
                  Confirm Disable
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRemoveId(null)}
                  className="rounded-lg border border-gray-300 bg-white px-3.5 py-1.5 font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <button
            type="button"
            disabled={loadingFactors}
            onClick={() => void handleStartEnroll()}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
          >
            Enable 2FA
          </button>
        </div>
      )}
    </div>
  )
}
