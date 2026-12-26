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
import './landing.css'

const cities = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune']
const prompts = [
  {
    label: 'Find a match',
    title: 'Say what sounds good.',
    copy: 'Give Genie a craving, a budget and anything you need to avoid. Start with one message.',
    quote: 'Something spicy and vegetarian under ₹300. No peanuts, and I have 30 minutes.',
    icon: MessageCircle,
  },
  {
    label: 'Check the details',
    title: 'See what fits.',
    copy: 'Genie checks the Twiggy menu for matching dishes. See the price, listed allergens and delivery estimate together.',
    quote: 'Mysore Masala Dosa · ₹272 · about 19 minutes',
    icon: Leaf,
  },
  {
    label: 'Review your cart',
    title: 'You have the final say.',
    copy: 'Ask for a change or review the cart as it is. Genie waits for you to approve before placing the simulated order.',
    quote: 'Review your order · 1 dish · ₹272',
    icon: ShieldCheck,
  },
]

function FlavorStrip() {
  const [paused, setPaused] = useState(false)
  return (
    <div className="flavorStrip" aria-label="Six delivery cities">
      <div className="flavorClip">
        <div className="flavorTrack" data-paused={paused}>
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1 || undefined}>
              {cities.map((city) => (
                <li key={city}>
                  {city}
                  <span aria-hidden="true">✳</span>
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
        {paused ? <Play size={18} /> : <Pause size={18} />}
      </button>
    </div>
  )
}

function Chilli({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 100 115" fill="none">
      <path d="M75 25C71 13 75 7 83 3" stroke="#386043" strokeWidth="6" strokeLinecap="round" />
      <path
        d="M83 26C92 40 83 66 61 88C49 100 27 110 7 108C28 98 37 83 42 63C48 39 60 17 83 26Z"
        fill="#ea471f"
        stroke="#a62419"
        strokeWidth="2"
      />
      <path d="M69 38C60 46 57 58 53 70" stroke="#ffb177" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

function AssistantGuide() {
  return (
    <section className="assistantGuide" id="how-mcp-works" aria-labelledby="mcp-heading">
      <div className="guideInner">
        <div className="guideCopy" data-reveal>
          <p className="landingKicker">
            <Plug size={17} /> Order from your assistant
          </p>
          <h2 id="mcp-heading">
            Your assistant.
            <br />
            <em>Same Twiggy cart.</em>
          </h2>
          <p>
            MCP lets a compatible assistant search Twiggy and prepare an order in the chat you
            already use.
          </p>
          <ol className="guideSteps">
            <li>
              <Plug size={20} />
              <div>
                <strong>Connect Twiggy</strong>
                <p>
                  Open MCP settings and add Twiggy’s link and your private token to your assistant.
                </p>
              </div>
            </li>
            <li>
              <MessageCircle size={20} />
              <div>
                <strong>Ask for a meal</strong>
                <p>Tell your assistant what you want. It checks Twiggy and shows the cart.</p>
              </div>
            </li>
            <li>
              <Check size={20} />
              <div>
                <strong>Approve when you’re ready</strong>
                <p>Review the total and confirm in the same chat.</p>
              </div>
            </li>
          </ol>
          <a href="#mcp" className="landingButton">
            Open MCP settings <ArrowUpRight size={19} />
          </a>
        </div>
        <div
          className="guideArt"
          data-reveal
          aria-label="A compatible assistant connects to Twiggy over MCP"
          role="img"
        >
          <div className="guideOrbit" />
          <img
            src="/chilli-paneer-hero-small.webp"
            width="600"
            height="600"
            alt=""
            loading="lazy"
          />
          <div className="guideWire">
            <span>
              <MessageCircle size={19} /> Your assistant
            </span>
            <i />
            <span>
              <img src="/mark.svg" alt="" width="24" height="24" /> Twiggy
            </span>
          </div>
          <div className="guideTag">
            <Check size={16} /> Cart ready for review
          </div>
          <Chilli className="guideChilli" />
        </div>
      </div>
    </section>
  )
}

export default function Landing() {
  const root = useRef<HTMLDivElement>(null)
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
          /* Native scrolling and story content remain available. */
        })
    }
    const hero = element.querySelector<HTMLImageElement>('.heroFood')
    if (hero) void hero.decode().then(startMotion, startMotion)
    else startMotion()
    return () => {
      cancelled = true
      cleanup?.()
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
            <a href="#menu">How Genie works</a>
            <a href="#how-mcp-works">Connect an assistant</a>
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
          <div className="heroInner">
            <div className="heroCopy">
              <p className="landingKicker">
                <Sparkles size={17} /> AI food ordering
              </p>
              <h1 id="landing-title">
                Hungry?
                <br />
                <em>Just ask.</em>
              </h1>
              <p className="heroDescription">
                Tell Genie what you’re craving. It finds dishes that fit your budget, taste and
                dietary needs. You review the cart and decide when to order.
              </p>
              <div className="heroLinks">
                <a className="landingButton" href="#chat">
                  Chat with Genie <ArrowUpRight size={20} />
                </a>
                <a className="heroLearn" href="#menu">
                  See how it works <ArrowDown size={17} />
                </a>
              </div>
              <p className="heroNote">Explore as a guest · Simulated orders only</p>
            </div>
            <div className="heroVisual" aria-hidden="true">
              <div className="heroSun" />
              <div className="heroPlate" data-hero-plate>
                <img
                  className="heroFood"
                  src="/noodle-plate.webp"
                  srcSet="/noodle-plate-small.webp 560w, /noodle-plate.webp 860w"
                  sizes="(max-width: 740px) 86vw, 51vw"
                  width="860"
                  height="860"
                  alt=""
                  fetchPriority="high"
                />
              </div>
              <div className="noodleLift" data-noodle-lift>
                <img src="/noodle-lift.webp" width="500" height="750" alt="" />
              </div>
              <img
                className="heroLime"
                data-herb
                src="/genie-lime.webp"
                width="240"
                height="240"
                alt=""
              />
              <Chilli className="heroChilli" />
              <div className="heroPrompt">
                <MessageCircle size={18} /> “Spicy, veg, under ₹300”
              </div>
              <div className="heroFilters">
                <span>
                  <Leaf size={16} /> Vegetarian
                </span>
                <span>
                  <Wallet size={16} /> Under ₹300
                </span>
                <span>
                  <Clock3 size={16} /> Within 30 min
                </span>
              </div>
            </div>
          </div>
        </section>
        <FlavorStrip />
        <section id="menu" className="orderStory" aria-labelledby="story-heading">
          <div className="storyIntro" data-reveal>
            <p className="landingKicker">
              <Flame size={17} /> Order with Genie
            </p>
            <h2 id="story-heading">From craving to cart.</h2>
          </div>
          <div className="storyLayout">
            <div className="storyChapters">
              {prompts.map(({ label, title, copy, quote, icon: Icon }, index) => (
                <article className="storyChapter" data-story-step={index} key={title}>
                  <div>
                    <p className="landingKicker">
                      <Icon size={18} />
                      {label}
                    </p>
                    <h3>{title}</h3>
                    <p>{copy}</p>
                    <p className="storyQuote">
                      <Icon size={18} />
                      {quote}
                    </p>
                    {index === prompts.length - 1 && (
                      <a
                        className="editorialLink"
                        href="#chat"
                        onClick={() => sessionStorage.setItem('twiggy-prompt', prompts[0].quote)}
                      >
                        Try this request <ArrowUpRight size={17} />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
            <div className="storyScene" aria-hidden="true" data-scene>
              <div className="sceneOrbit" />
              <div className="scenePlate scenePlateNoodles">
                <img
                  src="/noodle-plate-small.webp"
                  alt=""
                  width="560"
                  height="560"
                  loading="lazy"
                />
              </div>
              <div className="scenePlate scenePlateDosa">
                <img src="/masala-dosa.webp" alt="" width="680" height="680" loading="lazy" />
              </div>
              <Chilli className="sceneChilli" />
              <img
                src="/genie-lime.webp"
                className="sceneLime"
                width="240"
                height="240"
                alt=""
                loading="lazy"
              />
              <span className="sceneTag sceneTagPrompt">
                <MessageCircle size={18} /> Your craving
              </span>
              <span className="sceneTag sceneTagMatch">
                <Leaf size={18} /> Match found · ₹272 · about 19 min
              </span>
              <span className="sceneTag sceneTagReview">
                <ShieldCheck size={18} /> Preview ready · approve to order
              </span>
            </div>
          </div>
          <p className="storyFinePrint">
            Example order in Bengaluru. Food images illustrate the ordering flow.
          </p>
        </section>
        <AssistantGuide />
        <section className="landingEnd" data-reveal>
          <h2>What are you craving?</h2>
          <a className="landingButton" href="#chat">
            Chat with Genie <ArrowUpRight size={20} />
          </a>
        </section>
      </main>
      <footer className="landingFooter">
        <a className="brand" href="#">
          <img src="/mark.svg" width="32" height="32" alt="" />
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
