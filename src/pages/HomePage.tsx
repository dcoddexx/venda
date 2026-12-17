import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AnimatePresence,
  LazyMotion,
  domAnimation,
  useScroll,
  useTransform,
} from 'motion/react'
import * as m from 'motion/react-m'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileEdit,
  Landmark,
  Link2,
  MessageCircle,
  Pause,
  Percent,
  Play,
  Receipt,
  ShieldCheck,
  Wifi,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { formatNaira } from '../lib/format'

const REEL_SCENES = [
  { id: 'build', label: '1. Build' },
  { id: 'share', label: '2. Share' },
  { id: 'pay', label: '3. Pay & Upload' },
  { id: 'confirmed', label: '4. Confirmed' },
] as const

type SceneId = (typeof REEL_SCENES)[number]['id']

function AnimatedCounter({ target }: { target: number }) {
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const duration = 650

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.round(target * eased))
      if (progress < 1) {
        raf = requestAnimationFrame(step)
      }
    }

    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target])

  return <span className="tabular-nums">{formatNaira(display)}</span>
}

export function HomePage() {
  const { user } = useAuth()

  // Storyboard Reel state
  const [activeSceneIdx, setActiveSceneIdx] = useState(0)
  const [isPlaying, setIsPlaying] = useState(true)

  useEffect(() => {
    if (!isPlaying) return
    const timer = window.setInterval(() => {
      setActiveSceneIdx((prev) => (prev + 1) % REEL_SCENES.length)
    }, 4000)
    return () => window.clearInterval(timer)
  }, [isPlaying])

  const activeScene: SceneId = REEL_SCENES[activeSceneIdx].id

  // Scroll-linked 3-step timeline
  const timelineRef = useRef<HTMLDivElement | null>(null)
  const { scrollYProgress } = useScroll({
    target: timelineRef,
    offset: ['start 0.85', 'end 0.5'],
  })
  const lineScale = useTransform(scrollYProgress, [0, 1], [0, 1])

  // Interactive mini order preview state
  const [demoQty, setDemoQty] = useState(2)
  const [demoVatOn, setDemoVatOn] = useState(true)
  const unitPrice = 12500
  const deliveryFee = 2000
  const demoSubtotal = demoQty * unitPrice
  const demoVat = demoVatOn ? Math.round(demoSubtotal * 0.075 * 100) / 100 : 0
  const demoTotal = demoSubtotal + deliveryFee + demoVat

  return (
    <LazyMotion features={domAnimation}>
      <div className="min-h-screen overflow-x-clip bg-white text-gray-900">
        {/* Top Navigation */}
        <header className="sticky top-0 z-40 border-b border-gray-800/80 bg-[#111827]/95 text-white backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-base font-bold text-white shadow-sm">
                V
              </div>
              <span className="text-lg font-bold tracking-tight text-white">
                Venda
              </span>
            </Link>

            <nav className="hidden items-center gap-6 text-sm font-medium text-gray-300 md:flex">
              <a href="#how-it-works" className="transition hover:text-white">
                How It Works
              </a>
              <a href="#features" className="transition hover:text-white">
                Features
              </a>
              <a href="#pricing" className="transition hover:text-white">
                Pricing
              </a>
            </nav>

            <div className="flex items-center gap-2.5">
              {user ? (
                <Link
                  to="/dashboard"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
                >
                  Go to Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="rounded-xl px-3 py-2 text-sm font-medium text-gray-300 transition hover:bg-white/10 hover:text-white"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
                  >
                    Start Free
                  </Link>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Cinematic Dark Hero + Auto-Playing Motion Storyboard Reel */}
        <section className="relative overflow-hidden bg-[#111827] pt-12 pb-20 text-white sm:pt-16 sm:pb-28">
          {/* Subtle animated aurora & grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />
          <m.div
            aria-hidden="true"
            animate={{ scale: [1, 1.08, 1], opacity: [0.35, 0.5, 0.35] }}
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[36rem] -translate-x-1/2 rounded-full bg-indigo-600/30 blur-3xl"
          />
          <m.div
            aria-hidden="true"
            animate={{ scale: [1.05, 1, 1.05], opacity: [0.2, 0.35, 0.2] }}
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute right-0 bottom-0 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl"
          />

          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
            {/* Hero Copy */}
            <div className="lg:col-span-6">
              <m.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400"
              >
                <span aria-hidden="true" className="h-px w-6 bg-indigo-400/70" />
                <span>Invoice Links for Direct Bank Transfers</span>
              </m.div>

              <m.h1
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 120, damping: 18, delay: 0.08 }}
                className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl"
              >
                Turn every DM into a{' '}
                <span className="bg-gradient-to-r from-indigo-400 via-indigo-300 to-emerald-400 bg-clip-text text-transparent">
                  paid order.
                </span>
              </m.h1>

              <m.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.16 }}
                className="mt-5 max-w-xl text-base leading-relaxed text-gray-300 sm:text-lg"
              >
                Create itemized Naira (₦) invoice links in seconds, share them on WhatsApp,
                Instagram, or Facebook, receive direct bank transfers, and verify upload
                receipts in one clean dashboard.
              </m.p>

              <m.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.24 }}
                className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
              >
                <Link
                  to={user ? '/dashboard' : '/register'}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
                >
                  {user ? 'Open Dashboard' : 'Create Free Account'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-gray-700 bg-gray-800/70 px-6 py-3 text-sm font-semibold text-gray-200 transition hover:bg-gray-800"
                >
                  See How It Works
                </a>
              </m.div>

              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-gray-400">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Direct bank-to-bank transfers
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  5 free invoices, no card required
                </span>
              </div>
            </div>

            {/* Interactive Auto-Playing Motion Product Reel */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl border border-gray-700/80 bg-gray-900/90 p-4 shadow-2xl sm:p-5">
                {/* Reel Controls */}
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1 rounded-xl bg-gray-800/90 p-1">
                    {REEL_SCENES.map((scene, idx) => {
                      const active = idx === activeSceneIdx
                      return (
                        <button
                          key={scene.id}
                          type="button"
                          onClick={() => setActiveSceneIdx(idx)}
                          className={`relative rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                            active ? 'text-white' : 'text-gray-400 hover:text-gray-200'
                          }`}
                        >
                          {active && (
                            <m.span
                              layoutId="reel-pill"
                              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                              className="absolute inset-0 rounded-lg bg-indigo-600"
                            />
                          )}
                          <span className="relative z-10">{scene.label}</span>
                        </button>
                      )
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsPlaying((prev) => !prev)}
                    aria-label={isPlaying ? 'Pause product reel' : 'Play product reel'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-700 bg-gray-800 text-gray-300 transition hover:bg-gray-700 hover:text-white"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {/* Animated Stage */}
                <div className="relative min-h-[295px] overflow-hidden rounded-2xl border border-gray-800 bg-[#0B1120] p-4 sm:p-5">
                  <AnimatePresence mode="wait">
                    {activeScene === 'build' && (
                      <m.div
                        key="scene-build"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        transition={{ duration: 0.3 }}
                        className="space-y-3"
                      >
                        <div className="flex items-center justify-between text-xs text-gray-400">
                          <span className="font-semibold text-indigo-400">ORDER BUILDER</span>
                          <span>Customer: Chidinma O.</span>
                        </div>

                        <div className="space-y-2 rounded-xl border border-gray-800 bg-gray-900/80 p-3 text-xs">
                          <m.div
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.08 }}
                            className="flex justify-between text-gray-200"
                          >
                            <span>Ankara Tote Bag (x2)</span>
                            <span className="font-semibold tabular-nums">₦20,000.00</span>
                          </m.div>
                          <m.div
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.18 }}
                            className="flex justify-between text-gray-200"
                          >
                            <span>Silk Headwrap (x1)</span>
                            <span className="font-semibold tabular-nums">₦5,000.00</span>
                          </m.div>
                          <m.div
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.28 }}
                            className="flex justify-between text-gray-400"
                          >
                            <span>Lagos Dispatch Delivery</span>
                            <span className="tabular-nums">₦2,000.00</span>
                          </m.div>
                          <m.div
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.36 }}
                            className="flex justify-between text-gray-400"
                          >
                            <span>VAT (7.5%)</span>
                            <span className="tabular-nums">₦1,875.00</span>
                          </m.div>
                        </div>

                        <div className="flex items-center justify-between rounded-xl bg-indigo-600/20 px-4 py-3 border border-indigo-500/30">
                          <span className="text-xs font-semibold text-indigo-200">Grand Total</span>
                          <span className="text-lg font-bold text-white">
                            <AnimatedCounter target={28875} />
                          </span>
                        </div>
                      </m.div>
                    )}

                    {activeScene === 'share' && (
                      <m.div
                        key="scene-share"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        transition={{ duration: 0.3 }}
                        className="space-y-3.5"
                      >
                        <div className="flex items-center justify-between text-xs text-gray-400">
                          <span className="font-semibold text-emerald-400">WHATSAPP &amp; IG DM</span>
                          <span>1-Tap Share</span>
                        </div>

                        <m.div
                          initial={{ scale: 0.96, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ delay: 0.1 }}
                          className="flex items-center justify-between rounded-xl border border-indigo-500/40 bg-indigo-950/60 px-3.5 py-2.5"
                        >
                          <span className="font-mono text-xs text-indigo-200">
                            venda.ng/i/K8X92AB
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white">
                            <Copy className="h-3 w-3" />
                            Copied
                          </span>
                        </m.div>

                        <m.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.24 }}
                          className="ml-auto max-w-[90%] rounded-2xl rounded-tr-xs bg-emerald-700/90 p-3.5 text-xs text-white shadow-md"
                        >
                          <p className="font-semibold">Hello Chidinma,</p>
                          <p className="mt-1 text-emerald-100">
                            Here is your order invoice (#K8X92AB):
                          </p>
                          <p className="mt-1.5 font-bold tabular-nums">Total Due: ₦28,875.00</p>
                          <p className="mt-1 underline text-emerald-200">
                            Tap link for bank details &amp; receipt upload
                          </p>
                        </m.div>
                      </m.div>
                    )}

                    {activeScene === 'pay' && (
                      <m.div
                        key="scene-pay"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        transition={{ duration: 0.3 }}
                        className="space-y-3"
                      >
                        <div className="flex items-center justify-between text-xs text-gray-400">
                          <span className="font-semibold text-amber-400">MOBILE CHECKOUT</span>
                          <span>No Login Required</span>
                        </div>

                        <div className="rounded-xl border border-gray-800 bg-gray-900/90 p-3.5 text-xs">
                          <p className="text-gray-400">GTBank Transfer</p>
                          <div className="mt-1 flex items-center justify-between">
                            <span className="font-mono text-base font-bold tracking-wider text-white">
                              0123456789
                            </span>
                            <span className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                              Copy Account
                            </span>
                          </div>
                        </div>

                        <m.div
                          initial={{ scale: 0.94, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ delay: 0.2 }}
                          className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-3"
                        >
                          <div className="flex items-center gap-2.5">
                            <Receipt className="h-5 w-5 text-amber-400" />
                            <div>
                              <p className="text-xs font-semibold text-white">
                                transfer-receipt.png
                              </p>
                              <p className="text-[11px] text-amber-300">Sender: Chidinma O.</p>
                            </div>
                          </div>
                          <span className="animate-pulse rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                            Receipt Uploaded
                          </span>
                        </m.div>
                      </m.div>
                    )}

                    {activeScene === 'confirmed' && (
                      <m.div
                        key="scene-confirmed"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        transition={{ duration: 0.3 }}
                        className="flex flex-col items-center justify-center py-4 text-center"
                      >
                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20 ring-2 ring-emerald-500/40">
                          <svg
                            viewBox="0 0 24 24"
                            className="h-8 w-8 text-emerald-400"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <m.path
                              d="M5 13l4 4L19 7"
                              initial={{ pathLength: 0 }}
                              animate={{ pathLength: 1 }}
                              transition={{ duration: 0.55, ease: 'easeOut' }}
                            />
                          </svg>
                        </div>

                        <span className="mt-3 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300">
                          Status: Paid
                        </span>
                        <p className="mt-2 text-sm font-semibold text-white">
                          Payment Verified by Seller
                        </p>
                        <div className="mt-4 w-full rounded-xl border border-gray-800 bg-gray-900/90 px-4 py-3">
                          <p className="text-[11px] uppercase tracking-wider text-gray-400">
                            Total Revenue Paid
                          </p>
                          <p className="mt-1 text-xl font-bold text-emerald-400">
                            <AnimatedCounter target={148875} />
                          </p>
                        </div>
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Scroll-Linked 3-Step Flow */}
        <section id="how-it-works" className="bg-gray-50 py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                How Venda Works
              </span>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
                Create, Share, Verify in 3 steps
              </h2>
              <p className="mx-auto mt-3 max-w-2xl text-sm text-gray-600 sm:text-base">
                Replace messy screenshots and manual calculator totals in your DMs with one
                permanent checkout link.
              </p>
            </div>

            <div ref={timelineRef} className="relative mt-12">
              {/* Vertical progress line */}
              <div
                aria-hidden="true"
                className="absolute top-6 bottom-6 left-5 w-0.5 bg-gray-200 sm:left-1/2 sm:-translate-x-1/2"
              >
                <m.div
                  style={{ scaleY: lineScale, transformOrigin: 'top' }}
                  className="h-full w-full bg-indigo-600"
                />
              </div>

              <div className="space-y-8">
                {[
                  {
                    step: '01',
                    title: 'Create an itemized invoice',
                    desc: 'Add products, quantities, delivery fee, discount, and optional VAT. Venda generates a permanent 7-character link.',
                    icon: Link2,
                    color: 'bg-indigo-600 text-white',
                  },
                  {
                    step: '02',
                    title: 'Share directly in WhatsApp or IG DM',
                    desc: 'Send a pre-formatted Naira breakdown or copy the link for Instagram and Facebook DMs in one tap.',
                    icon: MessageCircle,
                    color: 'bg-emerald-600 text-white',
                  },
                  {
                    step: '03',
                    title: 'Verify receipt and dispatch',
                    desc: 'Buyers copy your account number, transfer directly to your bank, and upload their receipt for one-click confirmation.',
                    icon: CheckCircle2,
                    color: 'bg-amber-500 text-white',
                  },
                ].map((item, idx) => {
                  const Icon = item.icon
                  return (
                    <m.div
                      key={item.step}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.45, delay: idx * 0.08 }}
                      className="relative flex items-start gap-5 pl-14 sm:grid sm:grid-cols-2 sm:gap-10 sm:pl-0"
                    >
                      <div
                        className={`absolute top-1 left-1 flex h-9 w-9 items-center justify-center rounded-xl shadow-sm sm:left-1/2 sm:-translate-x-1/2 ${item.color}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>

                      <div
                        className={`rounded-2xl border border-gray-200 bg-white p-5 shadow-xs ${
                          idx % 2 === 0 ? 'sm:col-start-1 sm:text-right' : 'sm:col-start-2'
                        }`}
                      >
                        <span className="font-mono text-xs font-bold text-indigo-600">
                          STEP {item.step}
                        </span>
                        <h3 className="mt-1 text-lg font-bold text-gray-900">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-sm text-gray-600">{item.desc}</p>
                      </div>
                    </m.div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Bento Feature Grid + Interactive Mini VAT/Order Preview */}
        <section id="features" className="bg-white py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                  Vendor-First Toolkit
                </span>
                <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
                  Everything you need to close social sales faster
                </h2>
              </div>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {[
                {
                  title: 'Permanent Order Links',
                  desc: 'Every invoice keeps its /i/shortCode link permanently in your dashboard for quick re-sharing.',
                  icon: Link2,
                },
                {
                  title: 'Safe Unpaid Editing',
                  desc: 'Fix a quantity or delivery fee before payment without breaking the link. Buyers see an Updated badge.',
                  icon: FileEdit,
                },
                {
                  title: 'Live VAT Snapshots',
                  desc: 'Toggle VAT ON or OFF per order. Old invoices lock their original VAT rate even if rates change later.',
                  icon: Percent,
                },
                {
                  title: 'Instant Receipt Verification',
                  desc: 'Review transfer screenshots and sender names side by side, then confirm payment in one tap.',
                  icon: Landmark,
                },
                {
                  title: 'Realtime Online Presence',
                  desc: 'Show buyers a live green online indicator on your checkout page when you are active.',
                  icon: Wifi,
                },
                {
                  title: 'Admin-Ready Security',
                  desc: 'Protected routes, role-based access, and full audit logging across every order action.',
                  icon: ShieldCheck,
                },
              ].map((feat) => {
                const Icon = feat.icon
                return (
                  <m.div
                    key={feat.title}
                    whileHover={{ y: -4 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                    className="rounded-2xl border border-gray-200 bg-gray-50/70 p-6 transition-shadow hover:bg-white hover:shadow-md"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-bold text-gray-900">{feat.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-gray-600">
                      {feat.desc}
                    </p>
                  </m.div>
                )
              })}
            </div>

            {/* Interactive Mini Order Preview / VAT Toggle Teaser */}
            <div className="mt-12 rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-emerald-50/60 p-6 sm:p-8">
              <div className="grid items-center gap-8 lg:grid-cols-12">
                <div className="lg:col-span-6">
                  <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
                    Interactive Order Math Demo
                  </span>
                  <h3 className="mt-3 text-2xl font-bold text-gray-900">
                    Watch Naira totals update live
                  </h3>
                  <p className="mt-2 text-sm text-gray-600">
                    Adjust quantity or toggle 7.5% VAT to preview how Venda calculates clean,
                    dispute-free checkout totals for your customers.
                  </p>
                </div>

                <div className="lg:col-span-6">
                  <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-4">
                      <div>
                        <p className="text-sm font-bold text-gray-900">Luxury Gift Box</p>
                        <p className="text-xs text-gray-500">₦12,500.00 each</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDemoQty((q) => Math.max(1, q - 1))}
                          className="h-8 w-8 rounded-lg border border-gray-300 text-sm font-bold text-gray-700 hover:bg-gray-100"
                          aria-label="Decrease demo quantity"
                        >
                          -
                        </button>
                        <span className="w-6 text-center font-mono text-sm font-bold">
                          {demoQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDemoQty((q) => Math.min(20, q + 1))}
                          className="h-8 w-8 rounded-lg border border-gray-300 text-sm font-bold text-gray-700 hover:bg-gray-100"
                          aria-label="Increase demo quantity"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between rounded-xl bg-gray-50 px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-gray-700">
                        Apply 7.5% VAT
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={demoVatOn}
                        aria-label="Toggle demo VAT"
                        onClick={() => setDemoVatOn((v) => !v)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          demoVatOn ? 'bg-indigo-600' : 'bg-gray-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                            demoVatOn ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="mt-4 space-y-1.5 text-xs text-gray-600">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span className="tabular-nums">{formatNaira(demoSubtotal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Delivery</span>
                        <span className="tabular-nums">{formatNaira(deliveryFee)}</span>
                      </div>
                      {demoVatOn && (
                        <div className="flex justify-between">
                          <span>VAT (7.5%)</span>
                          <span className="tabular-nums">{formatNaira(demoVat)}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between rounded-xl bg-gray-900 px-4 py-3 text-white">
                      <span className="text-xs font-medium text-gray-300">Total Due</span>
                      <span className="text-lg font-bold tabular-nums">
                        {formatNaira(demoTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Transparent Pricing Teaser */}
        <section id="pricing" className="bg-gray-50 py-16 sm:py-24">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Simple Pricing
              </span>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
                Start free, scale when you grow
              </h2>
              <p className="mt-3 text-sm text-gray-600 sm:text-base">
                0% commission on your bank transfers. You keep 100% of every customer payment.
              </p>
            </div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2">
              {/* Free Plan */}
              <div className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Free</h3>
                  <p className="mt-1 text-xs text-gray-500">
                    For new sellers testing invoice links
                  </p>
                  <p className="mt-5 text-4xl font-extrabold tabular-nums text-gray-900">
                    ₦0
                    <span className="text-sm font-normal text-gray-500"> / forever</span>
                  </p>
                  <ul className="mt-6 space-y-2.5 text-sm text-gray-700">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Up to 5 order invoices
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      WhatsApp &amp; IG DM share links
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Bank transfer receipt verification
                    </li>
                  </ul>
                </div>

                <Link
                  to="/register"
                  className="mt-8 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 transition hover:bg-gray-50"
                >
                  Start Free
                </Link>
              </div>

              {/* Pro Plan */}
              <div className="flex flex-col justify-between rounded-2xl border-2 border-indigo-600 bg-white p-6 shadow-md">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-gray-900">Pro</h3>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                      Paystack Auto-Renew Coming Soon
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    For active WhatsApp &amp; Instagram stores
                  </p>
                  <p className="mt-5 text-4xl font-extrabold tabular-nums text-gray-900">
                    ₦2,400
                    <span className="text-sm font-normal text-gray-500"> / month</span>
                  </p>
                  <ul className="mt-6 space-y-2.5 text-sm text-gray-700">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Unlimited order &amp; invoice links
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Custom store logo on every checkout
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      0% commission on all customer transfers
                    </li>
                  </ul>
                </div>

                <Link
                  to="/register"
                  className="mt-8 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
                >
                  Create Free Account First
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Honest Trust Strip & Final CTA */}
        <section className="bg-[#111827] py-16 text-white">
          <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-gray-300">
              <span className="rounded-full border border-gray-700 bg-gray-800/80 px-4 py-1.5">
                Built for WhatsApp, Instagram &amp; Facebook Vendors
              </span>
              <span className="rounded-full border border-gray-700 bg-gray-800/80 px-4 py-1.5">
                0% Commission on Sales
              </span>
              <span className="rounded-full border border-gray-700 bg-gray-800/80 px-4 py-1.5">
                Direct Bank-to-Bank Transfers
              </span>
            </div>

            <h2 className="mt-8 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Ready to send your first Venda link?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-gray-400 sm:text-base">
              Set up your store name and payout bank details in under a minute.
            </p>
            <div className="mt-7">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-7 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-indigo-500"
              >
                {user ? 'Go to Dashboard' : 'Get Started Free'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Clean Footer */}
        <footer className="border-t border-gray-200 bg-white py-8 text-xs text-gray-500">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
            <p className="font-medium text-gray-700">
              Venda - Instant Order &amp; Invoice Links for Nigerian Social Vendors
            </p>
            <div className="flex flex-wrap items-center gap-5">
              <Link to="/pricing" className="hover:text-gray-900">
                Pricing
              </Link>
              <Link to="/about" className="hover:text-gray-900">
                About
              </Link>
              <Link to="/contact" className="hover:text-gray-900">
                Contact
              </Link>
              <Link to="/privacy" className="hover:text-gray-900">
                Privacy
              </Link>
              <Link to="/terms" className="hover:text-gray-900">
                Terms
              </Link>
              <Link to="/login" className="hover:text-gray-900">
                Sign In
              </Link>
              <Link to="/register" className="hover:text-gray-900">
                Register
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </LazyMotion>
  )
}
