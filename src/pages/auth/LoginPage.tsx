import { useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, Mail, ArrowRight } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { LoadingOverlay } from '../../components/ui/FullScreenLoader'
import { BrandLogo } from '../../components/ui/BrandLogo'
import { detectInAppBrowser } from '../../utils/inAppBrowser'
import { InAppBrowserBanner } from '../../components/auth/InAppBrowserBanner'
import { GoogleMark } from '../../components/auth/GoogleMark'

function parseOAuthError(search: string, hash: string): string | null {
  const queryParams = new URLSearchParams(search)
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)
  const errDesc =
    queryParams.get('error_description') ||
    hashParams.get('error_description') ||
    queryParams.get('error') ||
    hashParams.get('error')
  if (!errDesc) return null
  return errDesc.replace(/\+/g, ' ')
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [oauthLoading, setOauthLoading] = useState(false)
  const [error, setError] = useState<string | null>(() =>
    parseOAuthError(location.search, location.hash)
  )
  const [highlightBanner, setHighlightBanner] = useState(false)

  const inAppInfo = useMemo(() => detectInAppBrowser(), [])

  const handleGoogleSignIn = async () => {
    setError(null)
    if (inAppInfo.isInApp) {
      setHighlightBanner(true)
      document
        .getElementById('in-app-browser-banner')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }

    setOauthLoading(true)
    try {
      const redirectTo = `${window.location.origin.replace(/\/+$/, '')}/dashboard`
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      })
      if (oauthErr) {
        setError(oauthErr.message)
        setOauthLoading(false)
      }
    } catch {
      setError('Unable to start Google Sign-In. Please try again.')
      setOauthLoading(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (signInError) {
        setError(signInError.message)
        return
      }

      if (data.user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('is_onboarded')
          .eq('id', data.user.id)
          .maybeSingle()

        if (profile) {
          navigate(profile.is_onboarded ? '/dashboard' : '/onboarding', {
            replace: true,
          })
        }
      }
    } catch {
      setError('Unable to sign in right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-10">
      <LoadingOverlay
        open={submitting || oauthLoading}
        message={oauthLoading ? 'Redirecting to Google...' : 'Signing you in...'}
      />
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mb-4 flex justify-center">
            <BrandLogo size="lg" theme="light" to="/" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Welcome back to Venda
          </h1>
          <p className="mt-1.5 text-sm text-gray-500">
            Sign in to create and manage your order &amp; invoice links
          </p>
        </div>

        {inAppInfo.isInApp && (
          <InAppBrowserBanner
            appName={inAppInfo.appName}
            highlighted={highlightBanner}
          />
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={submitting || oauthLoading}
          className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 shadow-2xs transition hover:bg-gray-50 disabled:opacity-60"
        >
          <GoogleMark />
          Continue with Google
        </button>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-gray-200" />
          <span className="text-xs font-medium text-gray-400">
            or continue with email
          </span>
          <div className="h-px flex-1 bg-gray-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-gray-700">
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourstore.com"
                className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pr-4 pl-10 text-sm text-gray-900 placeholder:text-gray-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="login-password" className="block text-sm font-medium text-gray-700">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pr-11 pl-10 text-sm text-gray-900 placeholder:text-gray-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || oauthLoading}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-500">
          New to Venda?{' '}
          <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">
            Create a vendor account
          </Link>
        </p>
      </div>
    </div>
  )
}
