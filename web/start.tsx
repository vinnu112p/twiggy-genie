import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  Plug,
  Sparkles,
  Clock3,
  MapPin,
  Moon,
  Sun,
  Monitor,
} from 'lucide-react'
import { FoodPhoto } from './art.tsx'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/bricolage-grotesque'
import './style.css'
import './site.css'

const App = lazy(() => import('./main.tsx'))
class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed)
      return (
        <div className="loading">
          <p role="alert">Genie couldn’t open this page. Check your connection and try again.</p>
          <button className="primary" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      )
    return this.props.children
  }
}

function Landing() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? 'system')
  const modes = ['system', 'light', 'dark']
  const Theme = theme === 'system' ? Monitor : theme === 'light' ? Sun : Moon
  const next = modes[(modes.indexOf(theme) + 1) % 3]
  const signedIn = sessionStorage.getItem('twiggy-member') === 'true'
  return (
    <div className="landing">
      <header>
        <nav>
          <a className="brand" href="#">
            <img src="/mark.svg" alt="" width="40" height="40" />
            <span>
              Twiggy <em>Genie</em>
            </span>
          </a>
          <div className="grow" />
          <a className="navMcp" href="#mcp">
            <Plug size={18} /> Connect an assistant
          </a>
          <button
            className="icon"
            aria-label={'Theme: ' + theme + '. Switch to ' + next}
            title={'Switch to ' + next}
            onClick={() => {
              document.documentElement.dataset.theme = next
              setTheme(next)
              localStorage.setItem('twiggy-theme', next)
            }}
          >
            <Theme size={19} />
          </button>
          <a href={signedIn ? '#chat' : '#signin'} className="loginLink">
            {signedIn ? 'Open chat' : 'Sign in'}
          </a>
        </nav>
      </header>
      <main className="landingBody">
        <section className="hero">
          <div className="pitch">
            <div className="kicker">
              <Sparkles size={18} /> AI food ordering
            </div>
            <h1>
              Say what you
              <br />
              <em>crave.</em>
            </h1>
            <p>
              Tell Genie your budget, tastes and dietary needs. Find a dish that fits and order it
              right in the chat.
            </p>
            <div className="heroActions">
              <a className="primary" href="#chat">
                Chat with Genie <ArrowRight size={21} />
              </a>
              <a href="#mcp">
                <Plug size={19} />
                Connect via MCP
              </a>
            </div>
            <small>Explore as a guest · Simulated orders only</small>
          </div>
          <div className="heroArt" aria-label="Example search in Bengaluru">
            <div className="sunDisk" />
            <img
              fetchPriority="high"
              src="/genie.webp"
              width="768"
              height="512"
              alt="Genie waving from a bowl of noodles"
            />
            <div className="sampleAsk">“Spicy, veg and under ₹300”</div>
            <div className="sampleDish">
              <FoodPhoto tile={0} />
              <div>
                <strong>Mysore Masala Dosa</strong>
                <small>
                  <MapPin size={14} /> Bengaluru <Clock3 size={14} /> 19 min
                </small>
              </div>
              <b>₹272</b>
            </div>
          </div>
        </section>
        <section className="ideas">
          <h2>What sounds good?</h2>
          <div className="foodLinks">
            {(
              [
                ['Dosa', 0],
                ['Paneer', 1],
                ['Biryani', 3],
                ['Desserts', 5],
              ] as const
            ).map(([name, tile]) => (
              <a
                href="#chat"
                key={name}
                onClick={() =>
                  sessionStorage.setItem('twiggy-prompt', 'Show me ' + name.toLowerCase())
                }
              >
                <FoodPhoto tile={tile} />
                <span>{name}</span>
                <ArrowUpRight size={20} />
              </a>
            ))}
          </div>
        </section>
        <section className="explain">
          <div>
            <h2>Bring your own assistant</h2>
            <p>
              Use the same cart in Genie and a compatible MCP assistant. Connect with a private key,
              review your total and approve each order.
            </p>
          </div>
          <a href="#mcp">
            Set up MCP <ArrowRight size={18} />
          </a>
        </section>
        <footer>
          Menus from six Indian cities · Photos are illustrative · No payments or real deliveries.
          <details>
            <summary>How we use your data</summary>
            <p>
              We store your sign-in details, preferences, conversations and simulated orders to run
              this demo. Use a sample address. A mobile number is optional and works as a login
              name. Groq may receive your chat text and dish choices. Avoid sharing sensitive
              details in chat. When welcome mail is enabled, Brevo receives your email address and
              first name. Only connect assistants you trust. Revoke their access in Account → MCP
              connections.
            </p>
          </details>
        </footer>
      </main>
    </div>
  )
}
function Router() {
  const [route, setRoute] = useState(location.hash)
  useEffect(() => {
    const change = () => {
      setRoute(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  if (!['#chat', '#signin', '#mcp', '#signup'].includes(route)) return <Landing />
  return (
    <Suspense
      fallback={
        <p role="status" className="loading">
          Opening Genie…
        </p>
      }
    >
      <App key={route} />
    </Suspense>
  )
}
createRoot(document.getElementById('root')!).render(
  <Boundary>
    <Router />
  </Boundary>,
)
