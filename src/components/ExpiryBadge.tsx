import type { ExpiryStatus } from '../lib/dates'
import { InfoIcon } from './Icons'

export default function ExpiryBadge({ status }: { status: ExpiryStatus }) {
  if (status !== 'soon' && status !== 'expired') return null
  return (
    <span className={`badge badge--${status}`}>
      <InfoIcon size={14} />
      {status === 'soon' ? 'Expires Soon!' : 'Expired'}
    </span>
  )
}
