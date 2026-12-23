import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { usePlaidLink } from 'react-plaid-link'
import './BankReconnect.css'

const LINK_OPEN_TIMEOUT_MS = 15000
const LINK_OPEN_ERROR = 'Plaid couldn’t open secure sign-in. Try again.'

function SecureLink({ token, onOpen, onSuccess, onExit }) {
  const active = useRef(false)
  useLayoutEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])

  // Plaid may emit an exit callback while its iframe is being destroyed.
  const finish = callback => (...args) => {
    if (!active.current) return
    active.current = false
    callback(...args)
  }
  const reportExit = finish(onExit)
  const { open, ready, error } = usePlaidLink({
    token,
    onSuccess: finish(onSuccess),
    onExit: reportExit,
    onEvent: name => { if (active.current && name === 'OPEN') onOpen() },
  })
  const opening = useRef(false)
  useEffect(() => {
    if (!ready || opening.current) return
    opening.current = true
    try { open() } catch (cause) { reportExit(cause) }
  }, [ready, open, reportExit])
  useEffect(() => { if (error) reportExit(error) }, [error, reportExit])
  return null
}

export default function BankReconnect({ items, connections, checkedLabel, canReconnect, request, onReconnected, onViewAccounts, manualOpen=false, onCloseManual, onRecoveryOpenChange, bankStatus, onRetryStatus }) {
  const [selected,setSelected] = useState(null)
  const [token,setToken] = useState(null)
  const [busy,setBusy] = useState(false)
  const [linkOpen,setLinkOpen] = useState(false)
  const [verifying,setVerifying] = useState(false)
  const [verified,setVerified] = useState(false)
  const [error,setError] = useState('')
  const dialog = useRef(null)
  const opener = useRef(null)
  const count = item => connections.find(conn=>conn.itemId===item.item_id)?.accounts?.length
  const showDialog = Boolean(selected || manualOpen) && !linkOpen
  const inProgress = busy || Boolean(token) || verifying
  useEffect(() => {
    if (!token || linkOpen) return
    const timer = setTimeout(() => {
      setToken(null)
      setError(LINK_OPEN_ERROR)
    }, LINK_OPEN_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [token, linkOpen])
  useEffect(() => {
    const node = dialog.current
    if (showDialog && !node.open) node.showModal()
    else if (!showDialog && node.open) node.close()
  },[showDialog])
  const finish = () => {
    dialog.current?.close()
    setSelected(null)
    setToken(null)
    setVerified(false)
    setError('')
    if (manualOpen || !opener.current?.isConnected) onCloseManual()
    else opener.current.focus()
    onRecoveryOpenChange(false)
  }
  const close = () => { if (!inProgress) finish() }
  const complete = async () => {
    setToken(null)
    setLinkOpen(false)
    setVerifying(true)
    try {
      const connection = await onReconnected(selected.item_id)
      if (connection?.verified && !connection.code) {
        setVerified(true)
      } else if (connection?.code === 'ITEM_LOGIN_REQUIRED') {
        setError('Plaid still requires you to sign in to this bank. Try again.')
      } else {
        setError('Brevity couldn’t verify the bank connection after Plaid finished. Try again.')
      }
    } finally {
      setVerifying(false)
    }
  }
  const exit = cause => {
    setToken(null)
    setLinkOpen(false)
    setError(cause ? 'Secure sign-in did not finish. Try again.' : 'Sign-in was canceled.')
  }
  const start = async () => {
    if (inProgress || !selected || !canReconnect) return
    setBusy(true); setError('')
    try {
      const data = await request('/plaid-create-link-token',{method:'POST',body:JSON.stringify({itemId:selected.item_id})})
      if (!data.link_token) throw new Error('Secure sign-in could not be opened. Please try again.')
      setToken(data.link_token)
    } catch (cause) { setError(cause.message) }
    finally { setBusy(false) }
  }
  return <>
    {token && <SecureLink token={token} onOpen={()=>setLinkOpen(true)} onSuccess={complete} onExit={exit}/>}
    {items.length > 0 && <section className="bank-recovery-card" aria-label="Bank connection needs attention">
      <span className="bank-recovery-label">Sign-in required</span>
      <h3>{items.length===1 ? `${items[0].institution} needs your attention` : 'Your banks need your attention'}</h3>
      <p>Reconnect securely to resume updates. Your saved accounts and history remain available.</p>
      {items.map(item=><div className="bank-recovery-institution" key={item.item_id}>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#c5a46d" strokeWidth="1.5"><path d="m3 8 9-5 9 5H3Zm2 3v8m5-8v8m4-8v8m5-8v8M3 21h18"/></svg>
        <div><strong>{item.institution}</strong><small>{count(item) != null ? `${count(item)} existing accounts` : 'Existing connection'}</small></div>
        <button type="button" disabled={!canReconnect} onClick={event=>{opener.current=event.currentTarget;setSelected(item);onRecoveryOpenChange(true)}}>Reconnect securely</button>
      </div>)}
      {!canReconnect && <p>A household administrator must reconnect this bank.</p>}
      <div className="bank-recovery-footer"><span>Balances last verified {checkedLabel}</span><button type="button" onClick={onViewAccounts}>View saved accounts</button></div>
    </section>}
    <dialog ref={dialog} className="bank-reconnect-dialog" aria-labelledby="bank-reconnect-title" onCancel={event=>{event.preventDefault();close()}}>
      <button type="button" className="bank-reconnect-close" aria-label="Close reconnection" disabled={inProgress} onClick={close}>×</button>
      <span className="bank-reconnect-lock" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg></span>
      <h2 id="bank-reconnect-title">{selected ? `Reconnect ${selected.institution}` : 'Update bank sign-in'}</h2>
      {!selected ? <>
        {bankStatus?.loading ? <p role="status">Checking connected banks…</p> :
          bankStatus?.error ? <><p role="alert">{bankStatus.error}</p><button type="button" onClick={onRetryStatus}>Try again</button></> :
          !canReconnect ? <p>A household administrator must reconnect this bank.</p> :
          !bankStatus?.connections.length ? <p>No existing bank connections are available.</p> :
          <>
            <p>Choose the bank you want to update.</p>
            <div className="bank-sign-in-options">
              {bankStatus.connections.map(item=>{
                const accountCount = count(item)
                return <button type="button" key={item.item_id} onClick={()=>setSelected(item)}>
                  <strong>{item.institution}</strong>
                  <small>{accountCount==null?'Existing connection':`${accountCount} existing accounts`}</small>
                </button>
              })}
            </div>
          </>}
      </> : verified ? (
        <p role="status">Plaid confirms this bank is connected. No sign-in is required right now.</p>
      ) : <>
      <p>Continue to Plaid’s secure sign-in to restore this existing connection.</p>
      <ul><li>Keep your {selected && count(selected) != null ? `${count(selected)} existing accounts` : 'existing accounts'}</li><li>Preserve account mappings and history</li><li>Return here after secure sign-in</li></ul>
      {error && <p role="alert">{error}</p>}
      {inProgress ? (
        <p role="status">{verifying ? 'Checking bank connection…' : 'Opening secure sign-in…'}</p>
      ) : <button type="button" className="bank-reconnect-continue" onClick={start}>Continue securely</button>}
      </>}
      <button type="button" className={verified ? 'bank-reconnect-continue' : undefined} disabled={inProgress} onClick={close}>{verified ? 'Done' : 'Cancel'}</button>
    </dialog>
  </>
}
