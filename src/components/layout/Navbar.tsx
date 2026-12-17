import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { usePresence } from '../../hooks/usePresence'
import { getInitials } from '../../lib/format'
import { NotificationBell } from './NotificationBell'

export function Navbar() {
  const { user, profile, signOut } = useAuth()
  const isOnline = usePresence(user?.id)
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)

  // Home page and public checkout route use their own dedicated headers
  if (location.pathname === '/' || location.pathname.startsWith('/i/')) {
    return null
  }

  const handleSignOut = async () => {
    setMobileOpen(false)
    await signOut()
    navigate('/login', { replace: true })
  }

  const navLinkClass = (path: string) => {
    const active = location.pathname === path
    return `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      active
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
    }`
  }

  return (
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          to={user ? '/dashboard' : '/login'}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-base font-bold text-white shadow-xs">
            V
          </div>
          <span className="text-lg font-bold tracking-tight text-gray-900">
            Venda
          </span>
        </Link>

        {/* Desktop Nav */}
        {user ? (
          <div className="hidden items-center gap-2 md:flex">
            {profile?.is_onboarded && (
              <>
                <Link to="/dashboard" className={navLinkClass('/dashboard')}>
                  <LayoutDashboard className="h-4 w-4" />
                  Dashboard
                </Link>
                <Link to="/settings" className={navLinkClass('/settings')}>
                  <Settings className="h-4 w-4" />
                  Settings
                </Link>
                <Link to="/support" className={navLinkClass('/support')}>
                  <LifeBuoy className="h-4 w-4" />
                  Help
                </Link>
                {profile.role === 'admin' && (
                  <Link to="/admin" className={navLinkClass('/admin')}>
                    <ShieldCheck className="h-4 w-4" />
                    Admin
                  </Link>
                )}
              </>
            )}

            <div className="ml-2 flex items-center gap-3 border-l border-gray-200 pl-4">
              <NotificationBell userId={user.id} />
              <div className="flex items-center gap-2.5">
                <div className="relative">
                  <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-gray-200 bg-indigo-600 text-xs font-bold text-white">
                    {profile?.logo_url ? (
                      <img
                        src={profile.logo_url}
                        alt={profile.business_name ?? 'Vendor logo'}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(profile?.business_name, getInitials(user.email))
                    )}
                  </div>
                  <span
                    title={isOnline ? 'Online (Realtime)' : 'Connecting...'}
                    className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white ${
                      isOnline ? 'bg-emerald-500' : 'bg-gray-300'
                    }`}
                  />
                </div>
                <div className="hidden text-left lg:block">
                  <p className="max-w-[140px] truncate text-xs font-semibold text-gray-900">
                    {profile?.business_name || user.email}
                  </p>
                  <p className="text-[11px] font-medium text-emerald-600">
                    {isOnline ? 'Online' : 'Offline'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              Get Started
            </Link>
          </div>
        )}

        {/* Mobile menu toggle */}
        {user && (
          <div className="flex items-center gap-2 md:hidden">
            <NotificationBell userId={user.id} />
            <div className="relative">
              <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-gray-200 bg-indigo-600 text-xs font-bold text-white">
                {profile?.logo_url ? (
                  <img
                    src={profile.logo_url}
                    alt={profile.business_name ?? 'Vendor logo'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(profile?.business_name, getInitials(user.email))
                )}
              </div>
              <span
                className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${
                  isOnline ? 'bg-emerald-500' : 'bg-gray-300'
                }`}
              />
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        )}
      </div>

      {/* Mobile Drawer */}
      {user && mobileOpen && (
        <div className="border-t border-gray-200 bg-white px-4 py-3 md:hidden">
          <div className="mb-3 flex items-center justify-between border-b border-gray-100 pb-3">
            <div>
              <p className="text-sm font-semibold text-gray-900">
                {profile?.business_name || user.email}
              </p>
              <p className="text-xs font-medium text-emerald-600">
                {isOnline ? '● Online now' : '○ Connecting...'}
              </p>
            </div>
            {profile?.role === 'admin' && (
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                Admin
              </span>
            )}
          </div>
          <nav className="flex flex-col gap-1">
            {profile?.is_onboarded && (
              <>
                <Link
                  to="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className={navLinkClass('/dashboard')}
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Dashboard
                </Link>
                <Link
                  to="/settings"
                  onClick={() => setMobileOpen(false)}
                  className={navLinkClass('/settings')}
                >
                  <Settings className="h-4 w-4" />
                  Settings
                </Link>
                <Link
                  to="/support"
                  onClick={() => setMobileOpen(false)}
                  className={navLinkClass('/support')}
                >
                  <LifeBuoy className="h-4 w-4" />
                  Help &amp; Support
                </Link>
                {profile.role === 'admin' && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className={navLinkClass('/admin')}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Admin Portal
                  </Link>
                )}
              </>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </nav>
        </div>
      )}
    </header>
  )
}
