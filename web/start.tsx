import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import Landing from './landing.tsx'
import { AppSkeleton } from './skeleton.tsx'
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

function Router() {
  const [route, setRoute] = useState(location.hash)
  useEffect(() => {
    const change = () => {
      setRoute(location.hash)
      if (!['#menu', '#how-mcp-works'].includes(location.hash)) window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  if (!['#chat', '#signin', '#mcp', '#signup'].includes(route)) return <Landing />
  return (
    <Suspense fallback={<AppSkeleton />}>
      <App key={route} />
    </Suspense>
  )
}
createRoot(document.getElementById('root')!).render(
  <Boundary>
    <Router />
  </Boundary>,
)
