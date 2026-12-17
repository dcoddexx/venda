import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AuthProvider } from './contexts/AuthContext'
import { Navbar } from './components/layout/Navbar'
import { RouteRobotsManager } from './components/layout/RouteRobotsManager'
import {
  AdminRoute,
  GuestRoute,
  OnboardingRoute,
  ProtectedRoute,
} from './components/layout/ProtectedRoute'
import { HomePage } from './pages/HomePage'
import { PricingPage } from './pages/public/PricingPage'
import { AboutPage } from './pages/public/AboutPage'
import { ContactPage } from './pages/public/ContactPage'
import { PrivacyPage } from './pages/public/PrivacyPage'
import { TermsPage } from './pages/public/TermsPage'
import { LoginPage } from './pages/auth/LoginPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage'
import { OnboardingPage } from './pages/vendor/OnboardingPage'
import { SettingsPage } from './pages/vendor/SettingsPage'
import { DashboardPage } from './pages/vendor/DashboardPage'
import { SupportPage } from './pages/vendor/SupportPage'
import { PublicCheckoutPage } from './pages/public/PublicCheckoutPage'
import { AdminPortalPage } from './pages/admin/AdminPortalPage'

export function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <RouteRobotsManager />
          <AuthProvider>
            <div className="min-h-screen bg-gray-50 text-gray-900">
              <Navbar />
              <main>
                <Routes>
                  {/* Public Marketing & Legal Pages */}
                  <Route path="/" element={<HomePage />} />
                  <Route path="/pricing" element={<PricingPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/terms" element={<TermsPage />} />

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
                    <Route path="/support" element={<SupportPage />} />
                  </Route>

                  {/* Admin-Only Route */}
                  <Route element={<AdminRoute />}>
                    <Route path="/admin" element={<AdminPortalPage />} />
                  </Route>

                  {/* Fallback */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </main>
            </div>
          </AuthProvider>
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  )
}

export default App
