import { useState } from 'react'
import Field from '../components/Field'
import Logo from '../components/Logo'
import { useStore } from '../store/StoreContext'

type Mode = 'login' | 'signup'
interface Errors {
  email?: string
  password?: string
  form?: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function AuthPage() {
  const { login, signup } = useStore()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)

  function validate(mode: Mode): boolean {
    const next: Errors = {}
    if (!email.trim()) next.email = 'Enter your email address.'
    else if (!EMAIL_RE.test(email.trim())) next.email = 'That doesn’t look like an email address. Try name@example.com.'
    if (!password) next.password = 'Enter your password.'
    else if (mode === 'signup' && password.length < 6) next.password = 'Use at least 6 characters.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function submit(mode: Mode) {
    if (!validate(mode)) return
    setBusy(true)
    try {
      await (mode === 'login' ? login : signup)(email.trim(), password)
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Something went wrong. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-bg">
      <form
        className="auth-card"
        aria-labelledby="auth-title"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit('login')
        }}
      >
        <header className="auth-card__header">
          <Logo size={56} />
          <h1 id="auth-title">Welcome to Fridgr.ai!</h1>
        </header>

        <div className="auth-card__fields">
          <Field
            id="email"
            label="Email"
            type="email"
            value={email}
            onChange={setEmail}
            placeholder="name@example.com"
            autoComplete="email"
            autoFocus
            error={errors.email}
          />
          <Field
            id="password"
            label="Password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            error={errors.password}
          />
          {errors.form && (
            <p className="form-error" role="alert">
              {errors.form}
            </p>
          )}
        </div>

        <div className="auth-card__actions">
          <button type="submit" className="btn btn--primary" disabled={busy}>
            Log In
          </button>
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void submit('signup')}>
            Sign Up
          </button>
        </div>

        <p className="auth-card__hint">
          Demo mode: any email and password works. Log in as <code>tyler@example.com</code> to see the sample household.
        </p>
      </form>
    </div>
  )
}
