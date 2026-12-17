import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { Navbar } from './components/layout/Navbar'
import {
  AdminRoute,
  GuestRoute,
  OnboardingRoute,
  ProtectedRoute,
} from './components/layout/ProtectedRoute'
import { LoginPage } from './pages/auth/LoginPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage'
import { OnboardingPage } from './pages/vendor/OnboardingPage'
import { SettingsPage } from './pages/vendor/SettingsPage'
import { DashboardPage } from './pages/vendor/DashboardPage'
import { PublicCheckoutPage } from './pages/public/PublicCheckoutPage'
import { AdminPortalPage } from './pages/admin/AdminPortalPage'

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen bg-gray-50 text-gray-900">
          <Navbar />
          <main>
            <Routes>
              {/* Public Checkout Link */}
              <Route path="/i/:shortCode" element={<PublicCheckoutPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Guest Auth Routes */}
              <Route element={<GuestRoute />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              </Route>

              {/* Onboarding Route */}
              <Route element={<OnboardingRoute />}>
                <Route path="/onboarding" element={<OnboardingPage />} />
              </Route>

              {/* Authenticated & Onboarded Vendor Routes */}
              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>

              {/* Admin-Only Route */}
              <Route element={<AdminRoute />}>
                <Route path="/admin" element={<AdminPortalPage />} />
              </Route>

              {/* Default & Fallback */}
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </main>
        </div>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
