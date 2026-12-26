import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock3,
  Flame,
  Leaf,
  MessageCircle,
  Monitor,
  Moon,
  Pause,
  Play,
  Plug,
  ShieldCheck,
  Sparkles,
  Sun,
  Wallet,
} from 'lucide-react'
import { FoodPhoto } from './art.tsx'
import './landing.css'

const dishes = [
  { name: 'Dosa', tile: 0, prompt: 'Show me dosas under ₹300', caption: 'Crisp & golden' },
  { name: 'Paneer', tile: 1, prompt: 'Find something spicy with paneer', caption: 'Rich & fiery' },
  { name: 'Biryani', tile: 3, prompt: 'Find biryani for two', caption: 'Fragrant & slow cooked' },
  { name: 'Desserts', tile: 5, prompt: 'Show me desserts', caption: 'A sweet finish' },
]

const steps = [
  {
    title: 'Connect once',
    copy: 'In Twiggy, open MCP connections and create a private token. Add it with the server link in your compatible assistant.',
    icon: Plug,
  },
  {
    title: 'Ask for what you crave',
    copy: 'Tell your assistant what sounds good, what to avoid and how much you want to spend. It checks the live Twiggy menu and builds your cart.',
    icon: MessageCircle,
  },
  {
    title: 'Review and confirm',
    copy: 'Check the items, total and estimated delivery. Your assistant places the simulated order after you approve.',
    icon: ShieldCheck,
  },
]

function FlavorStrip() {
  const [paused, setPaused] = useState(false)
  const flavors = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune']
  return (
    <div className="flavorStrip" aria-label="Six delivery cities">
      <div className="flavorClip">
        <div className="flavorTrack" data-paused={paused}>
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1 || undefined}>
              {flavors.map((city) => (
                <li key={city}>
                  {city}
                  <Flame size={19} aria-hidden="true" />
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
      <button
        className="flavorControl"
        onClick={() => setPaused(!paused)}
        aria-label={paused ? 'Resume city marquee' : 'Pause city marquee'}
      >
        {paused ? <Play size={19} /> : <Pause size={19} />}
      </button>
    </div>
  )
}

function AssistantGuide() {
  const [active, setActive] = useState(0)
  function chooseStep(index: number) {
    setActive(index)
  }
  const StepIcon = steps[active].icon
  return (
    <section className="assistantGuide" id="how-mcp-works" aria-labelledby="mcp-heading">
      <div className="guideCopy" data-reveal>
        <p className="landingKicker">
          <Plug size={17} /> Order from your assistant
        </p>
        <h2 id="mcp-heading">
          Same cart.
          <br /> <em>Your chat.</em>
        </h2>
        <p>
          MCP is the connection that lets a compatible assistant use Twiggy. Here’s what ordering
          looks like from the other side.
        </p>
        <ol className="guideSteps">
          {steps.map((step, index) => (
            <li key={step.title}>
              <button aria-pressed={active === index} onClick={() => chooseStep(index)}>
                <step.icon size={20} />
                <span>{step.title}</span>
                <ArrowRight size={18} className="guideArrow" />
              </button>
            </li>
          ))}
        </ol>
        <a href="#mcp" className="editorialLink">
          Open MCP settings <ArrowUpRight size={17} />
        </a>
      </div>
      <div className="guideStage" data-reveal>
        <div className="demoWindow">
          <div className="demoHeader">
            <span>
              <img src="/mark.svg" width="28" height="28" alt="" /> Twiggy connection
            </span>
            <small>Example</small>
          </div>
          <div
            className="demoBody"
            role="region"
            aria-label={steps[active].title}
            aria-live="polite"
          >
            <div className="demoStep" key={active}>
              <p className="demoCaption">
                <StepIcon size={17} />
                {steps[active].title}
              </p>
              {active === 0 && (
                <div className="connectDemo">
                  <MessageCircle size={29} />
                  <span className="connectLine" />
                  <Plug size={22} />
                  <span className="connectLine" />
                  <img src="/mark.svg" alt="Twiggy" width="41" height="41" />
                </div>
              )}
              {active === 1 && (
                <div className="demoBubble">
                  “Something spicy and vegetarian under ₹300, ready in 30 minutes. No peanuts.”
                </div>
              )}
              {active === 2 && (
                <div className="demoReceipt">
                  <FoodPhoto tile={0} />
                  <span>
                    <strong>Mysore Masala Dosa</strong>
                    <small>Estimated 19 min · Ready for your review</small>
                  </span>
                  <b>₹272</b>
                </div>
              )}
              <p>{steps[active].copy}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default function Landing() {
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLElement>(null)
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? 'system')
  const modes = ['system', 'light', 'dark']
  const Theme = theme === 'system' ? Monitor : theme === 'light' ? Sun : Moon
  const next = modes[(modes.indexOf(theme) + 1) % 3]
  const signedIn = sessionStorage.getItem('twiggy-member') === 'true'

  useEffect(() => {
    const element = root.current
    if (!element) return
    let cancelled = false
    let cleanup: (() => void) | undefined
    const startMotion = () => {
      if (cancelled) return
      import('./landing-motion.ts')
        .then(({ startLandingMotion }) => {
          if (!cancelled) cleanup = startLandingMotion(element)
        })
        .catch(() => {
          /* Native scrolling and full content remain available. */
        })
    }
    const hero = element.querySelector<HTMLImageElement>('.heroFood')
    if (hero) void hero.decode().then(startMotion, startMotion)
    const menuSection = menu.current
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && menuSection) {
          menuSection.dataset.photos = 'visible'
          observer.disconnect()
        }
      },
      { rootMargin: '120px' },
    )
    if (menuSection) observer.observe(menuSection)
    return () => {
      cancelled = true
      cleanup?.()
      observer.disconnect()
    }
  }, [])

  return (
    <div className="landing" ref={root}>
      <header className="landingHeader">
        <nav aria-label="Main navigation">
          <a className="brand" href="#" aria-label="Twiggy Genie home">
            <img src="/mark.svg" alt="" width="38" height="38" />
            <span>
              Twiggy <em>Genie</em>
            </span>
          </a>
          <div className="landingNavLinks">
            <a href="#menu">Explore food</a>
            <a href="#how-mcp-works">How MCP works</a>
          </div>
          <div className="landingNavActions">
            <button
              className="icon"
              aria-label={'Theme: ' + theme + '. Switch to ' + next}
              onClick={() => {
                document.documentElement.dataset.theme = next
                setTheme(next)
                localStorage.setItem('twiggy-theme', next)
              }}
            >
              <Theme size={18} />
            </button>
            <a href={signedIn ? '#chat' : '#signin'} className="landingSignIn">
              {signedIn ? 'Open chat' : 'Sign in'}
            </a>
          </div>
        </nav>
      </header>
      <main className="landingMain">
        <section className="landingHero" aria-labelledby="landing-title">
          <div className="heroCopy">
            <p className="landingKicker">
              <Sparkles size={17} /> AI food ordering
            </p>
            <h1 id="landing-title">
              Talk spicy.
              <br />
              <em>Eat happy.</em>
            </h1>
            <p className="heroDescription">
              Tell Genie what you crave, what you avoid and what you want to spend. Find your next
              meal in a chat.
            </p>
            <div className="heroLinks">
              <a className="landingButton" href="#chat">
                Chat with Genie <ArrowUpRight size={21} />
              </a>
              <a className="heroLearn" href="#how-mcp-works">
                How MCP works <ArrowDown size={17} />
              </a>
            </div>
            <p className="heroNote">Browse as a guest · Simulated orders only</p>
          </div>
          <div className="heroVisual">
            <div className="plateOrbit" aria-hidden="true" />
            <div className="heroMeal" data-hero-meal>
              <img
                className="heroFood"
                src="/chilli-paneer-hero.webp"
                srcSet="/chilli-paneer-hero-small.webp 600w, /chilli-paneer-hero.webp 960w"
                sizes="(max-width: 730px) 490px, (max-width: 1000px) 50vw, 680px"
                width="960"
                height="960"
                alt="Chilli paneer with fresh lime, cilantro and red peppers"
                fetchPriority="high"
              />
            </div>
            <div className="heroPrompt">
              <MessageCircle size={18} />
              “Spicy, veg, under ₹300”
            </div>
            <div className="heroFilters">
              <span>
                <Leaf size={16} /> Veg
              </span>
              <span>
                <Wallet size={16} /> Under ₹300
              </span>
              <span>
                <Clock3 size={16} /> 30 min
              </span>
            </div>
            <svg
              className="spiceMark"
              aria-hidden="true"
              viewBox="0 0 64 64"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <path d="M31 3v58M3 32h58M10 10l44 44m0-44L10 54" />
            </svg>
          </div>
        </section>
        <FlavorStrip />
        <section id="menu" className="landingMenu" aria-labelledby="menu-heading" ref={menu}>
          <div className="menuHeading" data-reveal>
            <div>
              <p className="landingKicker">
                <Flame size={17} /> Find your flavour
              </p>
              <h2 id="menu-heading">What sounds good?</h2>
            </div>
            <p>Start with a craving. Genie checks your city, diet and budget against the menu.</p>
          </div>
          <div className="landingFoodGrid">
            {dishes.map((dish) => (
              <a
                data-reveal
                key={dish.name}
                className="landingFood"
                href="#chat"
                onClick={() => sessionStorage.setItem('twiggy-prompt', dish.prompt)}
              >
                <FoodPhoto tile={dish.tile} />
                <span className="foodArrow">
                  <ArrowUpRight size={19} />
                </span>
                <span className="foodLabel">
                  <small>{dish.caption}</small>
                  <strong>{dish.name}</strong>
                </span>
              </a>
            ))}
          </div>
          <p className="foodDisclaimer">Food photos are illustrative.</p>
        </section>
        <AssistantGuide />
        <section className="landingEnd" data-reveal>
          <div>
            <p className="landingKicker">
              <Check size={18} /> You approve every order
            </p>
            <h2>Ready for a bite?</h2>
          </div>
          <a className="landingButton" href="#chat">
            Chat with Genie <ArrowUpRight size={21} />
          </a>
        </section>
      </main>
      <footer className="landingFooter">
        <a className="brand" href="#">
          <img src="/mark.svg" width="32" height="32" alt="" />{' '}
          <span>
            Twiggy <em>Genie</em>
          </span>
        </a>
        <span>Hackathon demo · No real payments or deliveries</span>
        <details>
          <summary>How we use your data</summary>
          <p>
            We store sign-in details, preferences, conversations and simulated orders. Use a sample
            address and keep sensitive details out of chat. Groq may receive chat text and dish
            choices. When welcome mail is enabled, Brevo receives your email address and first name.
            You can revoke access in MCP connections.
          </p>
        </details>
      </footer>
    </div>
  )
}
