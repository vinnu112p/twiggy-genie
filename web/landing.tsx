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
  Plug,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import './landing.css'
import { ThemeButton } from './theme.tsx'

const cities = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune']
const prompts = [
  {
    title: 'Describe your meal',
    copy: 'Give Genie a craving, a budget and anything you need to avoid. Start with one message.',
    quote: 'Something spicy and vegetarian under ₹300. No peanuts, and I have 30 minutes.',
    icon: MessageCircle,
  },
  {
    title: 'Compare matching dishes',
    copy: 'Genie checks the Twiggy menu for matching dishes. See the price, listed allergens and delivery estimate together.',
    quote: 'Mysore Masala Dosa · ₹272 · about 19 minutes',
    icon: Leaf,
  },
  {
    title: 'Confirm your order',
    copy: 'Ask for a change or review the cart as it is. Genie waits for you to approve before placing the simulated order.',
    quote: 'Review your order · 1 dish · ₹272',
    icon: ShieldCheck,
  },
]

function FlavorStrip() {
  const [paused, setPaused] = useState(false)
  return (
    <button
      type="button"
      className="flavorStrip"
      aria-pressed={paused}
      onClick={() => setPaused(!paused)}
      aria-label={'Pause city marquee: ' + cities.join(', ')}
    >
      <span className="flavorClip" aria-hidden="true">
        <span className="flavorTrack" data-paused={paused}>
          {[0, 1].map((copy) => (
            <span className="cityRun" key={copy}>
              {cities.map((city) => (
                <span className="marqueeCity" key={city}>
                  {city}
                  <Flame size={18} />
                </span>
              ))}
            </span>
          ))}
        </span>
      </span>
    </button>
  )
}

const ingredientPhotos = {
  chilli: '/ingredients/chilli.webp',
  cardamom: '/ingredients/cardamom.webp',
  coriander: '/ingredients/coriander.webp',
  scallion: '/ingredients/scallion.webp',
  pistachio: '/ingredients/pistachio.webp',
  chilliSlice: '/ingredients/chilli-slice.webp',
  lime: '/genie-lime.webp',
} as const

function IngredientPhoto({
  ingredient,
  className,
}: {
  ingredient: keyof typeof ingredientPhotos
  className: string
}) {
  return (
    <img
      className={className}
      src={ingredientPhotos[ingredient]}
      alt=""
      loading="lazy"
      decoding="async"
    />
  )
}

const cravingDishes = [
  {
    name: 'Chilli paneer',
    photo: '/chilli-paneer-hero-small.webp',
    garnish: ['chilli', 'coriander'],
  },
  { name: 'Veg biryani', tile: 3, garnish: ['cardamom', 'coriander'] },
  { name: 'Veg manchurian', tile: 11, garnish: ['scallion', 'chilli'] },
  { name: 'Hakka noodles', photo: '/noodle-plate-small.webp', garnish: ['chilli', 'scallion'] },
  { name: 'Masala dosa', photo: '/masala-dosa.webp', garnish: ['coriander', 'chilli'] },
  { name: 'Gulab jamun', tile: 5, garnish: ['pistachio', 'cardamom'] },
] as const
const cravingPhotos = '/dishes.webp'

function CravingPlates() {
  const stage = useRef<HTMLDivElement>(null)
  const [nearby, setNearby] = useState(false)
  const [ready, setReady] = useState(false)
  const [{ current, previous }, setDish] = useState({ current: 0, previous: -1 })

  useEffect(() => {
    const element = stage.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setNearby(entry.isIntersecting), {
      rootMargin: '180px 0px',
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!nearby || ready) return
    const photos = [
      cravingPhotos,
      ...cravingDishes.flatMap((dish) => ('photo' in dish ? [dish.photo] : [])),
    ]
    const decoded = photos.map((source) => {
      const photo = new Image()
      photo.src = source
      return photo.decode()
    })
    let cancelled = false
    void Promise.all(decoded).then(
      () => {
        if (!cancelled) setReady(true)
      },
      () => {
        // Keep the first plate if a photo fails to load.
      },
    )
    return () => {
      cancelled = true
    }
  }, [nearby, ready])

  useEffect(() => {
    if (!nearby || !ready) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer: number | undefined
    function sync() {
      window.clearInterval(timer)
      if (motion.matches) setDish({ current: 0, previous: -1 })
      else if (!document.hidden)
        timer = window.setInterval(() => {
          setDish(({ current }) => ({
            current: (current + 1) % cravingDishes.length,
            previous: current,
          }))
        }, 1000)
    }
    sync()
    motion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearInterval(timer)
      motion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [nearby, ready])

  return (
    <div className="cravingStage" ref={stage} aria-hidden="true">
      {(ready ? cravingDishes : cravingDishes.slice(0, 1)).map((dish, index) => (
        <figure
          className="cravingSlide"
          key={dish.name}
          data-active={current === index}
          data-entering={previous !== -1 && current === index}
          data-exiting={previous === index}
        >
          {'photo' in dish ? (
            <img
              className="cravingPlate"
              src={dish.photo}
              alt=""
              width="600"
              height="600"
              loading="lazy"
            />
          ) : (
            <svg className="cravingPlate" viewBox="0 0 500 500">
              <defs>
                <clipPath id={'craving-dish-' + dish.tile}>
                  <circle cx="250" cy="250" r="218" />
                </clipPath>
              </defs>
              <circle cx="250" cy="250" r="242" fill="#dcc8ad" />
              <circle cx="250" cy="250" r="238" fill="#fff4df" />
              <image
                href={cravingPhotos}
                x={32 - (dish.tile % 4) * 436}
                y={32 - Math.floor(dish.tile / 4) * 436}
                width="1744"
                height="1744"
                clipPath={'url(#craving-dish-' + dish.tile + ')'}
              />
              <circle cx="250" cy="250" r="218" fill="none" stroke="#cfb89a" strokeWidth="2" />
            </svg>
          )}
          <IngredientPhoto
            ingredient={dish.garnish[0]}
            className="cravingGarnish cravingGarnishLead"
          />
          <IngredientPhoto
            ingredient={dish.garnish[1]}
            className="cravingGarnish cravingGarnishTrail"
          />
          <figcaption>{dish.name}</figcaption>
        </figure>
      ))}
    </div>
  )
}

function AssistantGuide() {
  return (
    <section className="assistantGuide" id="how-mcp-works" aria-labelledby="mcp-heading">
      <div className="guideInner">
        <div className="guideCopy">
          <h2 id="mcp-heading">
            Your assistant.
            <br />
            <em>Same Twiggy cart.</em>
          </h2>
          <p>
            MCP is how an assistant talks to Twiggy. Connect it once, ask for a meal in your usual
            chat, and approve the cart when it looks right.
          </p>
          <a href="#mcp" className="landingButton">
            Open MCP settings <ArrowUpRight size={19} />
          </a>
          <p className="compatibilityNote">
            Use a client that supports remote MCP and Twiggy’s bearer tokens. Setup varies by
            client.
          </p>
        </div>
        <div className="mcpStory">
          <article className="mcpPanel" data-reveal>
            <div className="mcpPanelHead">
              <Plug size={22} />
              <h3>Connect Twiggy</h3>
            </div>
            <p>
              Add Twiggy from your assistant’s connector settings. Create a token in Twiggy for each
              connection.
            </p>
            <div className="assistantNodes" aria-label="Example assistant apps">
              <span>
                <img
                  src="/assistant-logos/chatgpt.svg"
                  width="20"
                  height="20"
                  alt=""
                  loading="lazy"
                />
                ChatGPT
              </span>
              <span>
                <img
                  src="/assistant-logos/claude.svg"
                  width="20"
                  height="20"
                  alt=""
                  loading="lazy"
                />
                Claude
              </span>
              <span>
                <img
                  src="/assistant-logos/antigravity.svg"
                  width="20"
                  height="20"
                  alt=""
                  loading="lazy"
                />
                Antigravity
              </span>
            </div>
            <svg className="mcpPaths" viewBox="0 0 360 80" aria-hidden="true" fill="none">
              <path d="M55 0 C55 53 180 26 180 79 M180 0 V79 M305 0 C305 53 180 26 180 79" />
            </svg>
            <div className="twiggyNode">
              <img src="/mark.svg" alt="" width="34" height="34" />
              Twiggy
            </div>
          </article>
          <article className="mcpPanel" data-reveal>
            <div className="mcpPanelHead">
              <MessageCircle size={22} />
              <h3>Ask in your chat</h3>
            </div>
            <div className="mcpPrompt">“Find me something spicy and vegetarian under ₹300.”</div>
            <p className="mcpResponse">
              <img src="/mark.svg" alt="" width="24" height="24" />
              Twiggy checks the menu and sends the matches back to your assistant.
            </p>
          </article>
          <article className="mcpPanel" data-reveal>
            <div className="mcpPanelHead">
              <ShieldCheck size={22} />
              <h3>Review and approve</h3>
            </div>
            <div className="mcpReceipt">
              <div>
                <strong>Cart preview</strong>
                <span>1 × Mysore Masala Dosa</span>
              </div>
              <strong>₹272</strong>
            </div>
            <p>
              Your assistant shows the total and waits for your approval. The cart is also available
              in Genie.
            </p>
          </article>
        </div>
      </div>
    </section>
  )
}

export default function Landing() {
  const root = useRef<HTMLDivElement>(null)
  const signedIn = sessionStorage.getItem('twiggy-member') === 'true'

  useEffect(() => {
    const element = root.current
    if (!element) return
    if (location.hash === '#menu' || location.hash === '#how-mcp-works') {
      element.querySelector(location.hash)?.scrollIntoView()
    }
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
            <ThemeButton />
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
                <div className="noodleSink">
                  {' '}
                  <img src="/noodle-lift.webp" width="500" height="750" alt="" />
                </div>
              </div>
              <div className="heroPlate heroRim" data-hero-plate>
                <img
                  src="/noodle-plate.webp"
                  srcSet="/noodle-plate-small.webp 560w, /noodle-plate.webp 860w"
                  sizes="(max-width: 740px) 86vw, 51vw"
                  width="860"
                  height="860"
                  alt=""
                />
              </div>
              <img
                className="heroLime"
                data-herb
                src="/genie-lime.webp"
                width="240"
                height="240"
                alt=""
              />
              <IngredientPhoto ingredient="chilli" className="heroChilli" />
              <IngredientPhoto ingredient="scallion" className="heroScallion" />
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
            <h2 id="story-heading">From craving to cart.</h2>
          </div>
          <div className="storyLayout">
            <div className="storyChapters">
              {prompts.map(({ title, copy, quote, icon: Icon }, index) => (
                <article className="storyChapter" data-story-step={index} key={title}>
                  <div>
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
              <IngredientPhoto ingredient="coriander" className="sceneCoriander" />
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
              <div className="sceneTag sceneTagReview sceneCart">
                <ShieldCheck size={20} />
                <span>
                  <strong>Genie cart</strong>
                  <small>1 × Masala Dosa · Review ready</small>
                </span>
                <b>₹272</b>
              </div>
            </div>
          </div>
          <p className="storyFinePrint">
            Example order in Bengaluru. Food images illustrate the ordering flow.
          </p>
        </section>
        <AssistantGuide />
        <section className="landingEnd" aria-labelledby="craving-heading">
          <div className="cravingCopy" data-reveal>
            <h2 id="craving-heading" aria-label="What are you craving?">
              What are you{' '}
              <em>
                crav
                <span className="cravingLetter">
                  i
                  <IngredientPhoto ingredient="chilliSlice" className="cravingLetterDot" />
                </span>
                ng?
              </em>
            </h2>
            <p>Tell Genie what sounds good, what fits your budget, and what to leave out.</p>
            <p className="cravingPrompt">“Something spicy under ₹300”</p>
            <a className="landingButton" href="#chat">
              Chat with Genie <ArrowUpRight size={20} />
            </a>
          </div>
          <CravingPlates />
        </section>
      </main>
      <footer className="landingFooter">
        <a className="brand" href="#">
          <img src="/mark.svg" width="32" height="32" alt="" />
          <span>
            Twiggy <em>Genie</em>
          </span>
        </a>
        <span>Simulated orders only</span>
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
