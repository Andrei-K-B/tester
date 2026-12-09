import { useMemo, useState } from 'react'
import { memberBalances } from '../lib/expenses'
import { formatMoney } from '../lib/text'
import { useStore } from '../store/StoreContext'
import type { Member } from '../types'
import ConfirmModal from './ConfirmModal'
import Modal from './Modal'

type Confirming = { kind: 'leave' } | { kind: 'remove'; member: Member } | { kind: 'code' }

/** Members, invite code and leaving. The owner can also remove members and issue a new code. */
export default function HouseholdModal({ onClose }: { onClose: () => void }) {
  const {
    household,
    members,
    purchases,
    settlements,
    currentUser,
    leaveHousehold,
    removeMember,
    newInviteCode,
    showToast,
  } = useStore()
  const [confirming, setConfirming] = useState<Confirming | null>(null)
  const balances = useMemo(() => memberBalances(purchases, settlements), [purchases, settlements])
  if (!household || !currentUser) return null

  const isOwner = household.ownerId === currentUser.id
  const isLast = members.length <= 1
  const balanceOf = (id: string) => Math.round((balances.get(id) ?? 0) * 100) / 100

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(household!.inviteCode)
      showToast('Invite code copied.')
    } catch {
      showToast('Couldn’t copy automatically. Select the code and copy it by hand.', 'error')
    }
  }

  /** Warning about an unsettled balance, e.g. " You still owe $4.20. Settle up first." */
  function owesNote(id: string, name: string): string {
    const you = id === currentUser!.id
    const b = balanceOf(id)
    if (b > 0.005) return ` ${you ? 'You’re' : `${name} is`} still owed ${formatMoney(b)}. Settle up first.`
    if (b < -0.005) return ` ${you ? 'You still owe' : `${name} still owes`} ${formatMoney(-b)}. Settle up first.`
    return ''
  }

  if (confirming?.kind === 'leave') {
    return (
      <ConfirmModal
        title={`Leave ${household.name}?`}
        message={
          isLast
            ? `You’re the last member, so ${household.name} and everything in it (inventory, meals, grocery list and expenses) will be deleted for good.`
            : `You’ll lose access to its inventory, meals and expenses until someone invites you back.${
                isOwner ? ' Ownership passes to the longest-standing member.' : ''
              }${owesNote(currentUser.id, currentUser.name)}`
        }
        confirmLabel={isLast ? 'Leave and delete' : 'Leave household'}
        onConfirm={async () => {
          await leaveHousehold()
          onClose()
        }}
        onCancel={() => setConfirming(null)}
      />
    )
  }
  if (confirming?.kind === 'remove') {
    const { member } = confirming
    return (
      <ConfirmModal
        title={`Remove ${member.name}?`}
        message={`They keep their account but lose access to this household. Their past purchases stay in Expenses.${owesNote(
          member.id,
          member.name,
        )}`}
        confirmLabel="Remove member"
        onConfirm={() => removeMember(member.id)}
        onCancel={() => setConfirming(null)}
      />
    )
  }
  if (confirming?.kind === 'code') {
    return (
      <ConfirmModal
        title="Get a new invite code?"
        message="The current code stops working right away. Existing members aren’t affected."
        confirmLabel="New code"
        onConfirm={newInviteCode}
        onCancel={() => setConfirming(null)}
      />
    )
  }

  return (
    <Modal title="Household" onClose={onClose}>
      <div className="modal-form household">
        <h2 className="modal__title">{household.name}</h2>

        <section aria-labelledby="hh-members">
          <h3 id="hh-members" className="household__heading">
            Members
          </h3>
          <ul className="household__members">
            {members.map((m) => (
              <li key={m.id} className="household__member">
                <span className="member-pill" style={{ background: m.color }}>
                  {m.name}
                  {m.id === currentUser.id ? ' (you)' : ''}
                </span>
                {m.id === household.ownerId && <span className="household__tag">Owner</span>}
                {isOwner && m.id !== currentUser.id && (
                  <button
                    type="button"
                    className="btn btn--small btn--danger-ghost household__remove"
                    onClick={() => setConfirming({ kind: 'remove', member: m })}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="hh-invite">
          <h3 id="hh-invite" className="household__heading">
            Invite code
          </h3>
          <div className="menu__invite">
            <code>{household.inviteCode}</code>
            <button type="button" className="btn btn--small btn--ghost" onClick={() => void copyCode()}>
              Copy
            </button>
            {isOwner && (
              <button type="button" className="btn btn--small btn--ghost" onClick={() => setConfirming({ kind: 'code' })}>
                New code
              </button>
            )}
          </div>
          <p className="field__hint">
            Roommates join from the sign-up screen with this code.
            {isOwner ? ' Get a new one if it was shared somewhere it shouldn’t be.' : ''}
          </p>
        </section>

        <div className="modal__actions">
          <button type="button" className="btn btn--danger-ghost" onClick={() => setConfirming({ kind: 'leave' })}>
            Leave household
          </button>
        </div>
      </div>
    </Modal>
  )
}
