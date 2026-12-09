import { useEffect, useRef, useState } from 'react'
import type { Route } from '../lib/useHashRoute'
import { useStore } from '../store/StoreContext'
import HouseholdModal from './HouseholdModal'
import Logo from './Logo'

const TABS: { route: Route; label: string }[] = [
  { route: 'inventory', label: 'Inventory' },
  { route: 'meals', label: 'Meals' },
  { route: 'grocery', label: 'Grocery' },
  { route: 'expenses', label: 'Expenses' },
]

export default function Navbar({ route }: { route: Route }) {
  const { currentUser, household, logout, showToast } = useStore()
  const [open, setOpen] = useState(false)
  const [managing, setManaging] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  async function copyCode() {
    if (!household) return
    try {
      await navigator.clipboard.writeText(household.inviteCode)
      showToast('Invite code copied.')
    } catch {
      showToast('Couldn’t copy automatically. Select the code and copy it by hand.', 'error')
    }
  }

  return (
    <header className="topbar">
      <nav className="nav" aria-label="Main">
        <a className="nav__logo" href="#/inventory" aria-label="Fridgr.ai home">
          <Logo size={36} />
        </a>
        <ul className="nav__tabs">
          {TABS.map((t) => (
            <li key={t.route}>
              <a
                href={`#/${t.route}`}
                className={`nav__tab${route === t.route ? ' nav__tab--active' : ''}`}
                aria-current={route === t.route ? 'page' : undefined}
              >
                {t.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="nav__menu" ref={menuRef}>
          <button
            type="button"
            className="avatar"
            aria-haspopup="true"
            aria-expanded={open}
            aria-label="Account menu"
            onClick={() => setOpen((o) => !o)}
          >
            {currentUser?.name[0]?.toUpperCase() ?? '?'}
          </button>
          {open && (
            <div className="menu" aria-label="Account">
              <p className="menu__name">{currentUser?.name}</p>
              <p className="menu__muted">{currentUser?.email}</p>
              <hr />
              <p className="menu__muted">Household</p>
              <p className="menu__name">{household?.name}</p>
              <div className="menu__invite">
                <span className="menu__muted">Invite code</span>
                <code>{household?.inviteCode}</code>
                <button type="button" className="btn btn--small btn--ghost" onClick={() => void copyCode()}>
                  Copy
                </button>
              </div>
              <button
                type="button"
                className="btn btn--small btn--ghost menu__logout"
                onClick={() => {
                  setOpen(false)
                  setManaging(true)
                }}
              >
                Members &amp; settings
              </button>
              <hr />
              <button type="button" className="btn btn--small btn--primary menu__logout" onClick={() => void logout()}>
                Log out
              </button>
            </div>
          )}
        </div>
      </nav>
      {managing && <HouseholdModal onClose={() => setManaging(false)} />}
    </header>
  )
}
