import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'

export function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button
      className="icon themeButton"
      aria-label={label}
      title={label}
      onClick={() => {
        const next = dark ? 'light' : 'dark'
        document.documentElement.dataset.theme = next
        setDark(!dark)
        try {
          localStorage.setItem('twiggy-theme', next)
        } catch {
          /* The choice lasts for this visit. */
        }
      }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}
