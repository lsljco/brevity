// Included cached reads only. Startup performs the first sync separately.
export function startIncludedBankSync(refresh, {
  target = window, documentTarget = document, online = () => navigator.onLine,
  now = () => Date.now(), interval = setInterval, clear = clearInterval,
} = {}) {
  let lastAttempt = now(), busy = false, stopped = false
  let wasHidden = documentTarget.visibilityState === 'hidden'
  const check = async event => {
    // A real return or reconnection should not wait out the periodic throttle.
    const resumed = event?.type === 'online' || (wasHidden && documentTarget.visibilityState === 'visible')
    wasHidden = documentTarget.visibilityState === 'hidden'
    if (stopped || busy || !online() || documentTarget.visibilityState === 'hidden' || (!resumed && now() - lastAttempt < 5 * 60_000)) return
    lastAttempt = now()
    busy = true
    try { await refresh() } catch {
      // Retry only the included read. Never repeat a paid bank request.
      await new Promise(resolve => setTimeout(resolve, 3000))
      if (!stopped && online() && documentTarget.visibilityState !== 'hidden') {
        try { await refresh() } catch { /* Keep the published source warning. */ }
      }
    }
    finally { busy = false }
  }
  const timer = interval(check, 15 * 60_000)
  target.addEventListener('focus', check)
  target.addEventListener('online', check)
  documentTarget.addEventListener('visibilitychange', check)
  return () => {
    stopped = true
    clear(timer)
    target.removeEventListener('focus', check)
    target.removeEventListener('online', check)
    documentTarget.removeEventListener('visibilitychange', check)
  }
}
