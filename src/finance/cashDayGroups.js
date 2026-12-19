export function cashDayGroups(actuals, planCount = 0) {
  if (actuals.length + planCount <= 5) return { individual:actuals, groups:[] }
  const individual = [], grouped = new Map()
  for (const tx of actuals) {
    if (tx.pending || !tx.accountId || !Number.isFinite(Number(tx.amount))) {
      individual.push(tx)
      continue
    }
    const credit = Number(tx.amount) < 0
    const key = JSON.stringify([tx.accountId, credit])
    if (!grouped.has(key)) grouped.set(key, {key, accountId:tx.accountId, credit, rows:[], cents:0})
    const group = grouped.get(key)
    group.rows.push(tx)
    group.cents += Math.round(Math.abs(Number(tx.amount)) * 100)
  }
  return { individual, groups:[...grouped.values()] }
}

export function cashAccountLabel(account) {
  const name = account?.name || 'Bank account'
  const mask = String(account?.mask || '').slice(-4)
  const short = name.replace(/\bAccount\b/ig,'').trim() || name
  const abbreviation = short.length > 10 ? short.slice(0,9).trim()+'…' : short
  return { full:[account?.institution,name,mask].filter(Boolean).join(' · '),
    short:[abbreviation,mask].filter(Boolean).join(' ') }
}
