import React, { useEffect, useRef } from "react"
import { Link } from "react-router-dom"
import { ChevronDown, Smartphone, Store, Bike, Home as HomeIcon, ArrowRight } from "lucide-react"

/* ------------------------------------------------------------------ */
/*  Edit these values to update the landing page content.             */
/* ------------------------------------------------------------------ */
const SITE_URL = "https://doordish.in"
const PLAY_STORE_URL = "" // e.g. https://play.google.com/store/apps/details?id=...
const APP_STORE_URL = "" // e.g. https://apps.apple.com/in/app/...

// Replace with real numbers before going live.
const STATS = [
  { value: "500+", label: "restaurants", icon: "🏪", bg: "bg-orange-50" },
  { value: "10+", label: "cities", icon: "📍", bg: "bg-red-50" },
  { value: "1 Lakh+", label: "orders delivered", icon: "🛍️", bg: "bg-amber-50" },
]

// Leave a value empty to hide that icon.
const SOCIAL_LINKS = [
  { key: "instagram", label: "Instagram", short: "ig", url: "" },
  { key: "facebook", label: "Facebook", short: "f", url: "" },
  { key: "x", label: "X", short: "x", url: "" },
  { key: "youtube", label: "YouTube", short: "yt", url: "" },
  { key: "linkedin", label: "LinkedIn", short: "in", url: "" },
]

const ROUTES = {
  order: "/food/user",
  restaurantLogin: "/food/restaurant/login",
  restaurantOnboarding: "/food/restaurant/onboarding",
  deliveryLogin: "/food/delivery/login",
  terms: "/food/user/profile/terms",
  privacy: "/food/user/profile/privacy",
  refund: "/food/user/profile/refund",
  shipping: "/food/user/profile/shipping",
  cancellation: "/food/user/profile/cancellation",
  support: "/food/user/profile/support",
}

const LOGO = "/assets/images/doordish-logo.png"
const BRAND = "#FF5A1F"

const FEATURES_LEFT = [
  { icon: "🥗", label: "Healthy", bg: "bg-emerald-50" },
  { icon: "veg", label: "Veg Mode", bg: "bg-emerald-100/60" },
  { icon: "🥳", label: "Plan a Party", bg: "bg-orange-50" },
  { icon: "💸", label: "Under ₹250", bg: "bg-amber-50" },
]
const FEATURES_RIGHT = [
  { icon: "🍛", label: "Gourmet", bg: "bg-amber-50" },
  { icon: "🏷️", label: "Offers", bg: "bg-blue-50" },
  { icon: "⚡", label: "Quick Bites", bg: "bg-yellow-50" },
  { icon: "🍔", label: "Collections", bg: "bg-indigo-50" },
]

const APPS = [
  {
    title: "DoorDish User",
    desc: "Get the app now to order your favourite food from the best restaurants near you!",
    img: LOGO,
    to: ROUTES.order,
    tone: "orange",
  },
  {
    title: "DoorDish Restaurant",
    desc: "Partner with us to grow your restaurant business and manage orders with ease!",
    img: "/assets/images/Restaurant_logo_1.png",
    to: ROUTES.restaurantOnboarding,
    tone: "green",
  },
  {
    title: "DoorDish Delivery",
    desc: "Deliver with DoorDish and earn flexible daily income with zero hassle!",
    img: "/assets/images/Driver_logo_1.png",
    to: ROUTES.deliveryLogin,
    tone: "green",
  },
]

const FOOTER_COLUMNS = [
  {
    title: "About DoorDish",
    links: [
      { label: "Order Food", to: ROUTES.order },
      { label: "Help & Support", to: ROUTES.support },
    ],
  },
  {
    title: "For Restaurants",
    links: [
      { label: "Partner With Us", to: ROUTES.restaurantOnboarding },
      { label: "Restaurant Login", to: ROUTES.restaurantLogin },
    ],
  },
  {
    title: "For Delivery Partners",
    links: [
      { label: "Become a Rider", to: ROUTES.deliveryLogin },
      { label: "Rider Login", to: ROUTES.deliveryLogin },
    ],
  },
  {
    title: "Learn More",
    links: [
      { label: "Privacy", to: ROUTES.privacy },
      { label: "Terms of Service", to: ROUTES.terms },
      { label: "Refund Policy", to: ROUTES.refund },
      { label: "Shipping Policy", to: ROUTES.shipping },
      { label: "Cancellation Policy", to: ROUTES.cancellation },
    ],
  },
]

/* ------------------------------------------------------------------ */

function Wordmark({ className = "", dark = false }) {
  return (
    <span className={`font-[Outfit] font-black tracking-tight leading-none ${className}`}>
      <span className={dark ? "text-gray-900" : "text-white"}>Door</span>
      <span style={{ color: BRAND }}>D</span>
      <span className="text-[#3AAA0A]">i</span>
      <span style={{ color: BRAND }}>sh</span>
    </span>
  )
}

function PlayIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M3.6 1.8c-.3.3-.5.8-.5 1.4v17.6c0 .6.2 1.1.5 1.4l.1.1 9.9-9.9v-.2L3.7 1.7l-.1.1zm13.3 13.9-3.3-3.3v-.2l3.3-3.3.1.1 3.9 2.2c1.1.6 1.1 1.7 0 2.3l-3.9 2.2h-.1zm-.1.1-3.4-3.4-10 10c.4.4 1 .4 1.7.1l11.7-6.7m0-7.6L5.1 1.5c-.7-.4-1.3-.3-1.7.1l10 10 3.4-3.4z" />
    </svg>
  )
}

function AppleIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M16.37 1.43c0 1.14-.42 2.2-1.25 3.19-1 1.16-2.2 1.83-3.5 1.73a3.5 3.5 0 0 1-.03-.43c0-1.1.48-2.27 1.33-3.23.42-.49.96-.89 1.6-1.21.65-.31 1.26-.49 1.83-.52.02.16.02.31.02.47zm4.2 15.36c-.32.75-.7 1.44-1.14 2.07-.6.86-1.1 1.45-1.48 1.78-.59.54-1.22.82-1.9.84-.49 0-1.07-.14-1.75-.42-.69-.28-1.32-.42-1.9-.42-.6 0-1.25.14-1.94.42-.7.28-1.26.43-1.69.44-.65.03-1.3-.26-1.94-.86-.42-.36-.94-.98-1.56-1.86-.67-.94-1.22-2.03-1.65-3.27C1.16 14.17.93 12.85.93 11.57c0-1.46.32-2.72.95-3.78a5.56 5.56 0 0 1 2-2.02 5.36 5.36 0 0 1 2.7-.76c.53 0 1.23.16 2.1.49.86.33 1.41.49 1.66.49.18 0 .8-.19 1.86-.58 1-.36 1.84-.5 2.53-.45 1.87.15 3.28.89 4.21 2.22-1.68 1.02-2.5 2.44-2.49 4.27.02 1.42.53 2.61 1.54 3.55.46.44.97.78 1.54 1.01-.12.36-.25.7-.39 1.03z" />
    </svg>
  )
}

function StoreButton({ type, size = "lg", variant = "glass" }) {
  const isPlay = type === "play"
  const href = isPlay ? PLAY_STORE_URL : APP_STORE_URL
  const sizes = {
    lg: { box: "px-6 py-3 rounded-2xl", icon: "w-7 h-7", top: "text-[10px]", main: "text-base" },
    md: { box: "px-5 py-3 rounded-2xl", icon: "w-6 h-6", top: "text-[9px]", main: "text-sm" },
    sm: { box: "px-4 py-2 rounded-xl w-full", icon: "w-5 h-5", top: "text-[8px]", main: "text-xs" },
  }[size]
  const variants = {
    glass: "bg-black/80 hover:bg-black border border-white/20 backdrop-blur-md shadow-xl",
    solid: "bg-black hover:bg-gray-900 shadow-lg",
    outline: "bg-black border border-gray-700 hover:border-gray-500",
  }[variant]

  const content = (
    <>
      {isPlay ? (
        <PlayIcon className={`${sizes.icon} fill-current text-emerald-400`} />
      ) : (
        <AppleIcon className={`${sizes.icon} fill-current text-white`} />
      )}
      <span className="text-left">
        <span className={`block ${sizes.top} uppercase font-bold text-gray-300 tracking-wider leading-none`}>
          {isPlay ? "Get it on" : "Download on the"}
        </span>
        <span className={`block ${sizes.main} font-extrabold leading-tight tracking-tight`}>
          {isPlay ? "Google Play" : "App Store"}
        </span>
      </span>
    </>
  )

  const cls = `text-white flex items-center justify-center gap-3 transition-all hover:scale-105 ${sizes.box} ${variants} ${size !== "sm" ? "w-56 sm:w-auto" : ""}`

  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {content}
      </a>
    )
  }
  return (
    <span className={`${cls} cursor-default opacity-90`} title="Coming soon">
      {content}
    </span>
  )
}

function FeatureTile({ icon, label, bg }) {
  return (
    <div className="reveal bg-white rounded-3xl p-4 sm:p-5 shadow-[0_10px_30px_rgba(0,0,0,0.05)] border border-gray-100/80 flex flex-col items-center justify-center text-center w-32 h-32 sm:w-36 sm:h-36 group">
      <div className={`w-12 h-12 rounded-2xl ${bg} flex items-center justify-center text-2xl mb-2 group-hover:scale-110 transition-transform`}>
        {icon === "veg" ? (
          <span className="w-8 h-4 rounded-full bg-emerald-500 p-0.5 flex items-center justify-end">
            <span className="w-3 h-3 rounded-full bg-white shadow-md" />
          </span>
        ) : (
          icon
        )}
      </div>
      <span className="text-xs sm:text-sm font-bold text-gray-700 group-hover:text-[#FF5A1F] transition-colors">
        {label}
      </span>
    </div>
  )
}

function PhoneFrame({ children, className = "" }) {
  return (
    <div className={`relative w-64 sm:w-72 border-[10px] border-gray-900 rounded-[46px] bg-white shadow-[0_25px_60px_rgba(0,0,0,0.2)] overflow-hidden ${className}`}>
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-5 bg-gray-900 rounded-b-2xl z-40 flex items-center justify-center">
        <span className="w-2.5 h-2.5 rounded-full bg-gray-950 mr-2" />
        <span className="w-9 h-1.5 rounded-full bg-gray-800" />
      </div>
      {children}
    </div>
  )
}

export default function LandingPage() {
  const scrollerRef = useRef(null)
  const statsRef = useRef(null)
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=0&color=111111&data=${encodeURIComponent(PLAY_STORE_URL || SITE_URL)}`

  useEffect(() => {
    document.title = "DoorDish — Food delivered to your door"
    const root = scrollerRef.current
    if (!root) return
    const els = root.querySelectorAll(".reveal")
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible")
            io.unobserve(e.target)
          }
        })
      },
      { root, threshold: 0.15 }
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  const scrollToStats = () => statsRef.current?.scrollIntoView({ behavior: "smooth" })

  return (
    <div
      ref={scrollerRef}
      className="dd-landing h-[100dvh] w-full overflow-y-auto snap-y snap-proximity scroll-smooth bg-white text-gray-800 font-[Poppins] selection:bg-[#FF5A1F] selection:text-white"
    >
      <style>{`
        .dd-landing .reveal { opacity: 0; transform: translateY(24px); transition: opacity .7s ease, transform .7s ease; }
        .dd-landing .reveal.is-visible { opacity: 1; transform: none; }
        @keyframes dd-float { 0%,100% { transform: translateY(0) rotate(var(--r,0deg)); } 50% { transform: translateY(-14px) rotate(var(--r,0deg)); } }
        .dd-landing .float { animation: dd-float 6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .dd-landing .reveal { opacity: 1; transform: none; transition: none; }
          .dd-landing .float { animation: none; }
        }
      `}</style>

      {/* ============ HERO ============ */}
      <section className="snap-start relative w-full min-h-[100dvh] bg-gray-950 text-white flex flex-col justify-between overflow-hidden">
        <video
          className="absolute inset-0 w-full h-full object-cover scale-105"
          src="/assets/media/hero-bg-trim.mp4"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/40" />

        <header className="relative z-50 max-w-7xl mx-auto w-full px-4 sm:px-6 py-5 flex items-center justify-between gap-3">
          <a
            href="#download"
            className="flex items-center gap-2 text-sm sm:text-base font-semibold bg-black/40 hover:bg-black/60 px-3.5 py-1.5 rounded-full backdrop-blur-md border border-white/20 transition-colors hover:text-orange-300"
          >
            <Smartphone className="w-4 h-4 text-[#FF5A1F]" />
            <span>Get the App</span>
          </a>
          <nav className="flex items-center gap-1.5 md:gap-2.5">
            {[
              { label: "Home", short: "Home", to: "/", icon: HomeIcon },
              { label: "Restaurant Partner", short: "Restaurant", to: ROUTES.restaurantLogin, icon: Store },
              { label: "Delivery Partner", short: "Delivery", to: ROUTES.deliveryLogin, icon: Bike },
            ].map(({ label, short, to, icon: Icon }) => (
              <Link
                key={label}
                to={to}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-black/40 hover:bg-black/70 px-3 py-1.5 text-[11px] sm:text-[12px] font-bold shadow-lg backdrop-blur-md transition-all hover:border-orange-400/80 hover:text-orange-300 active:scale-95 md:px-4 md:py-2"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#FF5A1F]" />
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{label}</span>
              </Link>
            ))}
          </nav>
        </header>

        <div className="relative z-20 max-w-4xl mx-auto px-4 w-full my-auto text-center flex flex-col items-center py-10">
          <div className="mb-6 flex items-center justify-center gap-3 sm:gap-4">
            <img
              src={LOGO}
              alt=""
              className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl shadow-[0_10px_40px_rgba(255,90,31,0.45)]"
            />
            <h1>
              <span className="sr-only">DoorDish</span>
              <Wordmark className="text-6xl sm:text-8xl drop-shadow-[0_10px_40px_rgba(0,0,0,0.65)]" />
            </h1>
          </div>
          <p className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.1] mb-4 drop-shadow-lg font-[Outfit]">
            Hungry? Your favourite food,
            <br />
            at your door.
          </p>
          <p className="text-lg sm:text-2xl font-medium text-gray-200 mb-8 max-w-2xl leading-relaxed drop-shadow-md">
            Order from the best restaurants around you and get it delivered hot &amp; fast with DoorDish.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-6 w-full">
            <StoreButton type="play" />
            <StoreButton type="apple" />
          </div>
          <Link
            to={ROUTES.order}
            className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-base font-bold text-white shadow-[0_10px_30px_rgba(255,90,31,0.5)] transition-transform hover:scale-105 active:scale-95"
            style={{ backgroundColor: BRAND }}
          >
            Order on the web <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="relative z-20 pb-6 w-full flex justify-center">
          <button
            type="button"
            onClick={scrollToStats}
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-gray-300 hover:text-white transition-colors bg-black/30 hover:bg-black/50 px-4 py-2 rounded-full border border-white/10 backdrop-blur-sm"
          >
            Scroll down <ChevronDown className="w-4 h-4 animate-bounce" />
          </button>
        </div>
      </section>

      {/* ============ STATS ============ */}
      <section
        ref={statsRef}
        className="snap-start relative w-full min-h-[100dvh] py-16 bg-white overflow-hidden flex flex-col justify-center items-center"
      >
        <img
          src="/assets/images/burger-real.png"
          alt=""
          className="float absolute left-2 sm:left-12 lg:left-24 top-10 sm:top-20 w-24 sm:w-44 lg:w-60 pointer-events-none opacity-40 sm:opacity-100 drop-shadow-[0_20px_30px_rgba(0,0,0,0.15)]"
          style={{ "--r": "-12deg" }}
        />
        <img
          src="/assets/images/food_dish.png"
          alt=""
          className="float absolute right-2 sm:right-12 lg:right-24 top-8 sm:top-14 w-24 sm:w-40 lg:w-52 pointer-events-none opacity-40 sm:opacity-100 drop-shadow-[0_20px_30px_rgba(0,0,0,0.15)]"
          style={{ "--r": "6deg", animationDelay: "1.2s" }}
        />
        <img
          src="/assets/images/pizza-free.png"
          alt=""
          className="float absolute right-4 sm:right-16 lg:right-32 bottom-10 sm:bottom-16 w-24 sm:w-40 lg:w-56 pointer-events-none opacity-40 sm:opacity-100 drop-shadow-[0_20px_30px_rgba(0,0,0,0.15)]"
          style={{ "--r": "12deg", animationDelay: "2.4s" }}
        />
        <img
          src="/assets/images/dish-img.png"
          alt=""
          className="float absolute left-4 sm:left-20 bottom-12 sm:bottom-20 w-20 sm:w-32 lg:w-40 pointer-events-none opacity-30 sm:opacity-100 hidden sm:block drop-shadow-[0_20px_30px_rgba(0,0,0,0.15)]"
          style={{ "--r": "-6deg", animationDelay: "3.2s" }}
        />

        <div className="relative z-20 max-w-4xl mx-auto px-4 text-center flex flex-col items-center">
          <h2 className="reveal text-3xl sm:text-5xl lg:text-6xl font-extrabold text-gray-900 tracking-tight leading-tight mb-4 font-[Outfit]">
            Better food for
            <br />
            <span style={{ color: BRAND }}>more people</span>
          </h2>
          <p className="reveal text-gray-500 text-sm sm:text-xl lg:text-2xl max-w-xl mx-auto leading-relaxed mb-10 sm:mb-20 px-2">
            We help you discover new tastes from restaurants you love, delivered right to your doorstep.
          </p>
          <div className="reveal w-full max-w-3xl bg-white rounded-3xl border border-gray-100/90 shadow-[0_15px_40px_rgba(0,0,0,0.06)] px-5 sm:px-10 py-5 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-5 sm:gap-4">
            {STATS.map((s, i) => (
              <React.Fragment key={s.label}>
                {i > 0 && (
                  <>
                    <div className="w-full h-px bg-gray-100 sm:hidden" />
                    <div className="hidden sm:block w-px h-10 bg-gray-200" />
                  </>
                )}
                <div className="flex items-center gap-4 text-left w-full sm:w-auto justify-between sm:justify-start">
                  <div>
                    <div className="text-xl sm:text-3xl font-black text-gray-900 tracking-tight">{s.value}</div>
                    <div className="text-xs sm:text-sm font-semibold text-gray-400">{s.label}</div>
                  </div>
                  <div className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl ${s.bg} flex items-center justify-center text-xl sm:text-2xl shadow-inner`}>
                    {s.icon}
                  </div>
                </div>
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      {/* ============ FEATURES ============ */}
      <section className="snap-start relative w-full min-h-[100dvh] py-16 bg-gradient-to-b from-[#FFF3EE] via-[#FFF7F3] to-white flex flex-col justify-center items-center overflow-hidden">
        <div className="relative z-20 max-w-3xl mx-auto px-4 text-center mb-10">
          <h2 className="reveal text-4xl sm:text-5xl lg:text-6xl font-extrabold text-gray-900 tracking-tight leading-tight mb-4 font-[Outfit]">
            What’s waiting for you
            <br />
            on the <span style={{ color: BRAND }}>app?</span>
          </h2>
          <p className="reveal text-gray-500 text-base sm:text-lg max-w-md mx-auto leading-relaxed">
            Our app is packed with features that make ordering food easier than ever.
          </p>
        </div>

        <div className="relative z-20 max-w-6xl mx-auto px-4 w-full flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-12">
          <div className="grid grid-cols-2 gap-4 sm:gap-6">
            {FEATURES_LEFT.map((f) => (
              <FeatureTile key={f.label} {...f} />
            ))}
          </div>

          <PhoneFrame className="h-[420px] sm:h-[460px] mx-auto my-4 lg:my-0 z-30">
            <div className="w-full h-full bg-gradient-to-b from-orange-50/60 to-white flex flex-col items-center justify-center p-6 text-center">
              <div className="bg-white rounded-3xl p-6 shadow-xl border border-orange-100 flex flex-col items-center justify-center w-48 sm:w-52 h-48 sm:h-52">
                <div className="w-16 h-16 rounded-2xl border border-orange-100 flex items-center justify-center mb-3 relative">
                  <img src={LOGO} alt="" className="w-full h-full rounded-2xl" />
                  <span
                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full text-white flex items-center justify-center text-xs shadow-md"
                    style={{ backgroundColor: BRAND }}
                  >
                    ⏰
                  </span>
                </div>
                <p className="text-base font-extrabold text-gray-900 leading-snug">
                  Hot food,
                  <br />
                  delivered fast
                </p>
              </div>
            </div>
          </PhoneFrame>

          <div className="grid grid-cols-2 gap-4 sm:gap-6">
            {FEATURES_RIGHT.map((f) => (
              <FeatureTile key={f.label} {...f} />
            ))}
          </div>
        </div>
      </section>

      {/* ============ APPS ============ */}
      <section className="snap-start relative w-full min-h-[100dvh] py-16 bg-white flex flex-col justify-center items-center overflow-hidden">
        <div className="relative z-20 max-w-4xl mx-auto px-4 text-center mb-12">
          <h2 className="reveal mb-4">
            <Wordmark dark className="text-5xl sm:text-7xl" />
          </h2>
          <div className="reveal flex items-center justify-center gap-4 max-w-xl mx-auto">
            <span className="h-px bg-gray-300 flex-1" />
            <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.25em] text-gray-400 whitespace-nowrap">
              One platform, three apps
            </span>
            <span className="h-px bg-gray-300 flex-1" />
          </div>
        </div>

        <div className="relative z-20 max-w-6xl mx-auto px-4 w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {APPS.map((app) => {
            const orange = app.tone === "orange"
            return (
              <Link
                key={app.title}
                to={app.to}
                className={`reveal rounded-[32px] p-7 border hover:shadow-2xl transition-all duration-300 flex flex-col items-center text-center group h-full ${
                  orange
                    ? "bg-gradient-to-b from-[#FFF1EB] via-[#FFF7F3] to-[#FFF1EB] border-orange-200/70"
                    : "bg-gradient-to-b from-[#f0fdf4] via-[#f7fee7] to-[#ecfdf5] border-emerald-200/60"
                }`}
              >
                <div
                  className={`w-28 h-28 rounded-3xl bg-white flex items-center justify-center shadow-xl mb-6 group-hover:scale-105 transition-transform overflow-hidden p-2 border ${
                    orange ? "shadow-orange-500/10 border-orange-100" : "shadow-emerald-500/10 border-emerald-100"
                  }`}
                >
                  <img src={app.img} alt="" className="w-full h-full object-contain rounded-2xl" />
                </div>
                <h3 className="text-xl font-black text-gray-900 mb-2">{app.title}</h3>
                <p className="text-gray-500 font-medium text-xs sm:text-sm leading-relaxed mb-6">{app.desc}</p>
                <span
                  className={`mt-auto flex items-center gap-1 text-xs font-bold text-gray-700 transition-colors ${
                    orange ? "group-hover:text-[#FF5A1F]" : "group-hover:text-emerald-600"
                  }`}
                >
                  Check it out <span className="text-[10px]">▶</span>
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      {/* ============ DOWNLOAD ============ */}
      <section
        id="download"
        className="snap-start relative w-full min-h-[100dvh] py-16 bg-white flex flex-col justify-center items-center overflow-hidden px-4 sm:px-6"
      >
        <div className="reveal relative max-w-6xl w-full bg-gradient-to-r from-[#FFF1EB] via-[#FFF7F3] to-[#FFF1EB] border border-orange-200/60 rounded-[44px] shadow-[0_20px_50px_rgba(255,90,31,0.08)] p-8 sm:p-12 lg:p-16 flex flex-col lg:flex-row items-center justify-between gap-12 overflow-hidden">
          <div className="absolute right-0 bottom-0 w-96 h-96 bg-orange-200/25 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute left-1/3 top-0 w-80 h-80 bg-amber-200/25 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 text-center lg:text-left flex flex-col items-center lg:items-start max-w-xl">
            <h2 className="text-4xl sm:text-5xl lg:text-6xl font-black text-gray-900 tracking-tight mb-4 leading-tight font-[Outfit]">
              Download
              <br />
              the app <span style={{ color: BRAND }}>now!</span>
            </h2>
            <p className="text-gray-500 font-medium text-base sm:text-xl leading-relaxed mb-10">
              Experience seamless online ordering only on the DoorDish app.
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
              <StoreButton type="play" size="md" variant="solid" />
              <StoreButton type="apple" size="md" variant="solid" />
            </div>
          </div>

          <div className="relative z-10 flex-shrink-0">
            <PhoneFrame className="h-[380px] sm:h-[420px]">
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                <p className="text-xs sm:text-sm font-semibold text-gray-500 mb-5 max-w-[170px] leading-snug">
                  Scan the QR code to get the app
                </p>
                <div className="p-3.5 bg-white rounded-3xl border border-orange-200/90 shadow-md">
                  <img
                    src={qrSrc}
                    alt="QR code to download DoorDish"
                    className="w-36 h-36 sm:w-40 sm:h-40 object-contain rounded-2xl"
                    loading="lazy"
                  />
                </div>
              </div>
            </PhoneFrame>
          </div>
        </div>
      </section>

      {/* ============ FOOTER ============ */}
      <footer className="snap-start bg-black text-gray-300 pt-16 pb-12 border-t border-gray-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Link to="/" className="mb-12 inline-flex items-center gap-3">
            <img src={LOGO} alt="" className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl" />
            <Wordmark className="text-4xl sm:text-5xl" />
          </Link>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-8 lg:gap-12 text-sm mb-12">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.title}>
                <h4 className="font-bold text-white tracking-wide text-base mb-4">{col.title}</h4>
                <ul className="space-y-2.5 text-gray-400">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <Link to={l.to} className="hover:text-white transition-colors">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div className="col-span-2 md:col-span-1">
              {SOCIAL_LINKS.some((s) => s.url) && (
                <>
                  <h4 className="font-bold text-white tracking-wide text-base mb-4">Social Links</h4>
                  <div className="flex items-center gap-2.5 mb-6 flex-wrap">
                    {SOCIAL_LINKS.filter((s) => s.url).map((s) => (
                      <a
                        key={s.key}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={s.label}
                        className="w-8 h-8 rounded-full bg-white text-black font-bold text-xs flex items-center justify-center hover:bg-[#FF5A1F] hover:text-white transition-colors uppercase"
                      >
                        {s.short}
                      </a>
                    ))}
                  </div>
                </>
              )}
              <h4 className="font-bold text-white tracking-wide text-base mb-4">Get the App</h4>
              <div className="space-y-3 max-w-[200px]">
                <StoreButton type="apple" size="sm" variant="outline" />
                <StoreButton type="play" size="sm" variant="outline" />
              </div>
            </div>
          </div>

          <div className="pt-8 border-t border-gray-800 text-[11px] sm:text-xs text-gray-400 leading-relaxed">
            By continuing past this page, you agree to our{" "}
            <Link to={ROUTES.terms} className="underline hover:text-white">Terms of Service</Link>,{" "}
            <Link to={ROUTES.privacy} className="underline hover:text-white">Privacy Policy</Link> and{" "}
            <Link to={ROUTES.refund} className="underline hover:text-white">Refund Policy</Link>. All trademarks are
            properties of their respective owners. © {new Date().getFullYear()} DoorDish. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  )
}
