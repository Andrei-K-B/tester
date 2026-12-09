import { useState, type FormEvent } from 'react'
import Field from '../components/Field'
import Logo from '../components/Logo'
import { useStore } from '../store/StoreContext'

export default function HouseholdSetupPage() {
  const { currentUser, createHousehold, joinHousehold, logout } = useStore()
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string>()
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string>()
  const [busy, setBusy] = useState<'create' | 'join' | null>(null)

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setNameError('Give your household a name, like “Apartment 4B”.')
    if (name.trim().length > 40) return setNameError('Keep the name under 40 characters.')
    setNameError(undefined)
    setBusy('create')
    try {
      await createHousehold(name.trim())
    } catch (err) {
      setNameError(err instanceof Error ? err.message : 'Couldn’t create the household. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault()
    if (!code.trim()) return setCodeError('Enter the invite code a roommate sent you.')
    setCodeError(undefined)
    setBusy('join')
    try {
      await joinHousehold(code.trim())
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Couldn’t join the household. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="setup">
      <header className="setup__header">
        <Logo size={36} />
        <h1>Account Creation</h1>
        <button type="button" className="btn btn--small btn--ghost setup__logout" onClick={() => void logout()}>
          Log out
        </button>
      </header>
      <main className="setup__body">
        <p className="setup__intro">
          Hi {currentUser?.name}! Start a household for your roommates, or join one you’ve been invited to.
        </p>
        <div className="setup__cards">
          <form className="setup-card" onSubmit={(e) => void handleCreate(e)} noValidate>
            <h2>Create a Household</h2>
            <Field
              id="household-name"
              label="Household name"
              value={name}
              onChange={setName}
              placeholder="Apartment 4B"
              maxLength={60}
              error={nameError}
            />
            <button type="submit" className="btn btn--primary" disabled={busy !== null}>
              Create Household
            </button>
          </form>

          <form className="setup-card" onSubmit={(e) => void handleJoin(e)} noValidate>
            <h2>Join with Invite Code</h2>
            <Field
              id="invite-code"
              label="Invite code"
              value={code}
              onChange={(v) => setCode(v.toUpperCase())}
              placeholder="PF48XD"
              maxLength={12}
              hint="Ask a roommate for the code in their account menu."
              error={codeError}
            />
            <button type="submit" className="btn btn--primary" disabled={busy !== null}>
              Join Household
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}
