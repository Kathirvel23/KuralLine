import React, { useState } from 'react';
import { ArrowRight, PhoneCall, Check } from 'lucide-react';

interface LandingViewProps {
  onSignIn: () => Promise<void>;
  authLoading: boolean;
  authError: string | null;
}

const HERO_IMG = `${import.meta.env.BASE_URL}src/assets/images/hero_voice_studio_1797259572980.jpg`;
const SUPERMARKET_IMG = `${import.meta.env.BASE_URL}src/assets/images/industry_supermarket_1797259571055.jpg`;

const SAMPLE_DIALOGUE = [
  {
    speaker: 'AI Agent',
    tamil: 'வணக்கம் அண்ணா! அன்னபூர்ணா சூப்பர் மார்க்கெட் பேசுறேன். உங்களுக்கு என்ன வேண்டும்?',
    english: 'Hello brother! Annapoorna Super Market speaking. What would you like today?',
  },
  {
    speaker: 'Customer',
    tamil: 'எனக்கு பத்து கிலோ அரிசி வேண்டும்.',
    english: 'I need ten kilograms of rice.',
  },
  {
    speaker: 'AI Agent',
    tamil: 'சரி அண்ணா! எந்த அரிசி வேண்டும்? பொன்னி பச்சரிசி ₹68, புழுங்கல் அரிசி ₹64 இருக்கு.',
    english: 'Sure brother! Which variety would you like? Ponni raw rice is ₹68 and boiled rice is ₹64.',
  },
  {
    speaker: 'Customer',
    tamil: 'பொன்னி புழுங்கல் அரிசி பத்து கிலோ போடுங்க, அப்புறம் ஒரு லிட்டர் நல்லெண்ணெய்.',
    english: 'Pack ten kilos of Ponni boiled rice and one litre of gingelly oil.',
  },
];

const VERTICALS = [
  {
    name: 'Supermarkets & Grocery',
    number: '+91 44 4812 9041',
    language: 'Tamil',
    outcome: 'Captures item weights, brands, and doorstep delivery address.',
  },
  {
    name: 'Hospitals & Clinics',
    number: '+91 422 4910 332',
    language: 'Tamil & Tanglish',
    outcome: 'Matches symptoms to doctors and confirms clinic appointment slots.',
  },
  {
    name: 'Restaurants & Messes',
    number: '+91 452 4018 712',
    language: 'Tamil',
    outcome: 'Takes parcel orders, spice notes, and pickup timings during rush hour.',
  },
  {
    name: 'Auto Service & Real Estate',
    number: '+91 80 4719 2210',
    language: 'Tanglish, Hindi, English',
    outcome: 'Books vehicle pickup slots and weekend property site visits.',
  },
];

export const LandingView: React.FC<LandingViewProps> = ({
  onSignIn,
  authLoading,
  authError,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [storeImgFailed, setStoreImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            KuralLine
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#how-it-works"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#tamil-call"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Tamil Demo
            </a>
            <a
              href="#industries"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Industries
            </a>
            <a
              href="#languages"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Languages
            </a>
          </nav>

          <button
            type="button"
            onClick={() => void onSignIn()}
            disabled={authLoading}
            className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {authLoading ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
              <div className="space-y-5">
                <p className="text-sm font-medium text-teal-800">
                  Regional AI Telephone Assistants · Built for Indian Businesses
                </p>
                <h1
                  className="text-4xl lg:text-[46px] font-bold tracking-tight text-slate-900 leading-[1.12]"
                  style={{ textWrap: 'balance' }}
                >
                  Answer every customer phone call naturally in Tamil and regional languages.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Give each store, clinic, restaurant, or service centre its own dedicated phone
                  number. Customers speak naturally—no keypad menus—while your AI voice agent
                  collects confirmed orders, appointments, and enquiries straight into your
                  dashboard.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    disabled={authLoading}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <PhoneCall className="w-4 h-4" />
                    {authLoading ? 'Opening Workspace...' : 'Launch Business Console'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#tamil-call"
                    className="px-4 py-3 text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap"
                  >
                    Read live Tamil call example
                  </a>
                </div>
                {authError && (
                  <p className="text-sm text-red-700">{authError}</p>
                )}
                <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>Dedicated +91 phone lines</span>
                  <span aria-hidden="true">·</span>
                  <span>Live Gemini voice streaming</span>
                  <span aria-hidden="true">·</span>
                  <span>Tamil, Tanglish, Hindi, Telugu, Kannada, Malayalam</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMG}
                    alt="Modern Indian business reception desk with dedicated telephone handset"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-slate-600 bg-gradient-to-br from-slate-100 to-teal-50">
                    <PhoneCall className="w-10 h-10 text-teal-700 mb-3" />
                    <p className="text-sm font-medium">KuralLine Voice Operations Desk</p>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-6 text-white">
                  <p className="text-xs text-slate-200 font-mono tabular-nums">
                    +91 44 4812 9041 · Annapoorna Super Market · Tamil
                  </p>
                  <p className="text-base font-medium mt-1">
                    “வணக்கம் அண்ணா! உங்களுக்கு என்ன வேண்டும்?”
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column full-width operational proof strip below hero */}
          <div
            id="how-it-works"
            className="mt-14 pt-10 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8"
          >
            <div>
              <p className="text-xs font-mono tabular-nums text-slate-500">01</p>
              <h3 className="text-base font-semibold text-slate-900 mt-1">
                Dedicated Business Line
              </h3>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Assign a phone number, regional greeting, voice persona, and live price catalog to
                each branch.
              </p>
            </div>
            <div>
              <p className="text-xs font-mono tabular-nums text-slate-500">02</p>
              <h3 className="text-base font-semibold text-slate-900 mt-1">
                Natural Regional Speech
              </h3>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Customers talk freely in everyday Tamil or their local language—never pressing 1 or
                2 on rigid menus.
              </p>
            </div>
            <div>
              <p className="text-xs font-mono tabular-nums text-slate-500">03</p>
              <h3 className="text-base font-semibold text-slate-900 mt-1">
                Structured Data Capture
              </h3>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Quantities, item varieties, delivery addresses, and clinic time slots are extracted
                and confirmed live.
              </p>
            </div>
            <div>
              <p className="text-xs font-mono tabular-nums text-slate-500">04</p>
              <h3 className="text-base font-semibold text-slate-900 mt-1">
                Instant Staff Queue
              </h3>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Confirmed orders and full call transcripts arrive immediately in your operations
                table for fulfillment.
              </p>
            </div>
          </div>
        </section>

        {/* Concrete Supermarket Tamil Call Example */}
        <section id="tamil-call" className="bg-white border-y border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <p className="text-xs text-slate-500">
                    Supermarket Scenario · Tamil Voice Order
                  </p>
                  <h2
                    className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900"
                    style={{ textWrap: 'balance' }}
                  >
                    From a casual Tamil phone call to a ready-to-pack grocery order.
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Instead of keeping customers waiting on hold during peak morning hours, the AI
                    assistant clarifies rice varieties, adds extra items, confirms the bill, and
                    logs the order for store staff.
                  </p>
                </div>

                <div className="rounded-xl overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-100">
                  {!storeImgFailed ? (
                    <img
                      src={SUPERMARKET_IMG}
                      alt="South Indian neighborhood supermarket counter with Ponni rice sacks"
                      referrerPolicy="no-referrer"
                      onError={() => setStoreImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-sm text-slate-500">
                      Annapoorna Super Market Counter
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 flex flex-col justify-between bg-slate-50 border border-slate-200 rounded-xl p-6 lg:p-8 space-y-6">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Annapoorna Super Market
                    </h3>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      Line +91 44 4812 9041 · Tamil (ta-IN) · Order Capture
                    </p>
                  </div>
                  <span className="text-xs font-medium text-teal-800">
                    Try this live after sign-in
                  </span>
                </div>

                <div className="space-y-5">
                  {SAMPLE_DIALOGUE.map((turn, idx) => (
                    <div key={idx} className="space-y-1">
                      <p className="text-xs font-medium text-slate-500">
                        {turn.speaker}
                      </p>
                      <p className="text-sm font-medium text-slate-900 leading-relaxed">
                        {turn.tamil}
                      </p>
                      <p className="text-xs text-slate-500">{turn.english}</p>
                    </div>
                  ))}
                </div>

                <div className="pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      Structured Order Saved Automatically
                    </p>
                    <p className="text-sm text-slate-800">
                      10 kg Ponni Boiled Rice (₹640) · 1 L Gingelly Oil (₹420)
                    </p>
                  </div>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 shrink-0">
                    ₹1,060
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Industries & Regional Languages */}
        <section id="industries" className="max-w-7xl mx-auto px-6 py-16">
          <div className="max-w-2xl space-y-2 mb-10">
            <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
              One platform across every phone-driven local business
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Load ready-made industry blueprints in one click or configure your own store catalog,
              clinic schedule, or service bay slots.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {VERTICALS.map((item) => (
              <div
                key={item.name}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <p className="text-xs font-mono tabular-nums text-slate-500">
                    {item.number} · {item.language}
                  </p>
                  <h3 className="text-base font-semibold text-slate-900">{item.name}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.outcome}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-900 text-left transition-colors cursor-pointer"
                >
                  Configure & test line →
                </button>
              </div>
            ))}
          </div>

          <div
            id="languages"
            className="mt-14 pt-8 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Starting with Tamil, ready for pan-India regional expansion
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Tamil (தமிழ்) · Tanglish · Hindi (हिन्दी) · Telugu (తెలుగు) · Kannada (ಕನ್ನಡ) ·
                Malayalam (മലയാളம்) · Indian English
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={authLoading}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start free workspace
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
