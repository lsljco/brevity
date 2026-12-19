import CashDayGroup from './CashDayGroup.jsx'
import { cashDayGroups } from './cashDayGroups.js'
import { useEffect, useId, useRef, useState } from 'react'
import {forecastPlanPresentation} from './forecastPlanPresentation.js'
import { fmtMoney } from './projection.js'
import { bankBalanceMovement, cashForecastSourceSeverity } from './calendarSemantics.js'
import { isTransferTransaction } from './reportingData.js'
import { sortAndFilterTransactions, transactionDescription } from './transactionList.js'

export function CashForecastIntro({ monthName, showBankActivity, error, freshnessMessage, freshnessStatus, balanceMessage, balanceStatus, excludedAccountCount = 0, unmappedTransactionCount = 0, balanceSource = 'stored account balances', balanceVerifiedLive = false, todayPlanUnresolved = false }) {
  const sourceSeverity = cashForecastSourceSeverity({ error, freshnessStatus, balanceStatus, unmappedTransactionCount })
  return <header className="finance-calendar-intro finance-calendar-intro--compact" aria-labelledby="cash-forecast-title">
    <div><h1 id="cash-forecast-title">Cash Forecast</h1><p className="finance-forecast-subtitle">View upcoming cash activity and select a date for details.</p></div>
    <span className={`finance-calendar-source-status finance-calendar-source-status--${sourceSeverity}`} role="status" title={error || balanceMessage || freshnessMessage || balanceSource}>
      {error ? 'Bank update failed' : !balanceVerifiedLive ? 'Estimated · bank freshness unverified' : freshnessStatus !== 'fresh' ? 'Estimated · transaction update needed' : todayPlanUnresolved ? 'Payments need confirmation' : 'Bank snapshot verified'}
    </span>
  </header>

}

export default function CashForecastAgenda({
  groupActions={},
  vendorOrder='',
  cells,
  projection,
  actualsByDate,
  showBankActivity,
  todayKey,
  selectedDay,
  historicalBalances,
  recordedBalances = {},
  monthName,
  balanceSource,
  balanceVerifiedLive,
  todayPlanUnresolved,
  hasCashAccounts = true,
  onSelectDay,
  onEditBalance,
}) {
  const [picked,setPicked] = useState('')
  const [showEarlier, setShowEarlier] = useState(false)
  const agendaRef = useRef(null)
  const pendingDetailFocusRef = useRef(false)
  const detailId = `cash-forecast-day-detail-${useId().replace(/:/g, '')}`
  const orderRows=rows=>vendorOrder?[...rows].sort((a,b)=>String(a.vendorName||'Unassigned').localeCompare(String(b.vendorName||'Unassigned'))*(vendorOrder==='desc'?-1:1)):sortAndFilterTransactions(rows)
  const days = cells
    .filter(cell => cell.cur)
    .map(cell => {
      const key = `${cell.year}-${String(cell.month + 1).padStart(2, '0')}-${String(cell.day).padStart(2, '0')}`
      const point = projection.get(key)
      const planned = orderRows((point?.txns || []).filter(tx=>!showBankActivity || !forecastPlanPresentation(tx,point).matched).map(tx=>{const display=forecastPlanPresentation(tx,point);return {...tx,amount:display.matched?0:display.amount,forecastLabel:display.label}}))
      const bank = orderRows(showBankActivity && key <= todayKey ? (actualsByDate?.[key] || []) : [])
      const postedBank = bank.filter(transaction => !transaction?.pending)
      const pendingBank = bank.filter(transaction => transaction?.pending)
      const reconstructedBalance = key < todayKey ? historicalBalances[key] : undefined
      return {
        key,
        currentBalance:point?.currentBalance,
        planned,
        bank,
        plannedNet:Number(point?.remainingDelta ?? point?.delta ?? 0),
        bankNet:bankBalanceMovement(postedBank),
        pendingNet:bankBalanceMovement(pendingBank),
        postedBankCount:postedBank.length,
        pendingBankCount:pendingBank.length,
        balanceIsRecorded:Number.isFinite(recordedBalances[key]),
        balance:Number.isFinite(recordedBalances[key]) ? recordedBalances[key] : reconstructedBalance !== undefined ? reconstructedBalance : key < todayKey ? undefined : point?.bal,
        balanceIsReconstructed:reconstructedBalance !== undefined,
      }
    })
    .filter(day => Number.isFinite(day.balance) || day.key === todayKey || day.key === selectedDay || day.balanceIsRecorded || day.balanceIsReconstructed || day.planned.length > 0 || day.bank.length > 0)

  const includesToday = days.some(day => day.key === todayKey)
  const earlierCount = includesToday ? days.filter(day => day.key < todayKey).length : 0
  const chosen = days.find(day=>day.key===picked)
  const visibleDays = chosen ? [chosen] : includesToday && !showEarlier ? days.filter(day => day.key >= todayKey || day.key === selectedDay) : days

  useEffect(() => {
    if (!selectedDay || !pendingDetailFocusRef.current || typeof window === 'undefined') return undefined
    const frame = window.requestAnimationFrame(() => {
      pendingDetailFocusRef.current = false
      const detailHeader = agendaRef.current?.closest('.finance-forecast-workspace')?.querySelector('.finance-calendar-day-header')
      const detail = detailHeader?.closest('.finance-card')
      if (!detail) return
      detail.id = detailId
      detail.tabIndex = -1
      detail.scrollIntoView({
        behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block:'start',
      })
      detail.focus({ preventScroll:true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [detailId, selectedDay])

  if (!hasCashAccounts) {
    return (
      <div className="finance-calendar-agenda-empty" role="status">
        No checking or savings account is selected. Choose a cash account to build a cash forecast; non-cash accounts are not converted into a $0 balance.
      </div>
    )
  }

  return (
    <div ref={agendaRef} className="finance-calendar-mobile-agenda" aria-label={`${monthName} cash forecast agenda`}>
      <div className="cash-date-picker">
        <div><strong>{monthName}</strong><button type="button" aria-pressed={!chosen} onClick={()=>{setPicked('');setShowEarlier(true);onSelectDay(null)}}>All days</button></div>
        <div className="cash-dates">
          {['Su','Mo','Tu','We','Th','Fr','Sa'].map(label=><span key={label}>{label}</span>)}
          {cells.map(({year,month,day,cur},i)=>{
            if(!cur)return <span key={i}/>
            const date=year+'-'+String(month+1).padStart(2,'0')+'-'+String(day).padStart(2,'0')
            const item=days.find(d=>d.key===date)
            const amount=Number.isFinite(item?.balance)?fmtMoney(item.balance):'Balance unavailable'
            return <button type="button" key={date} aria-pressed={chosen?.key===date} aria-current={date===todayKey?'date':undefined}
              disabled={!item} aria-label={date+', '+amount} data-activity={Boolean(item?.planned.length||item?.bank.length)}
              onClick={()=>{setPicked(date);onSelectDay(null)}}>{day}</button>
          })}
        </div>
      </div>
      {!chosen && earlierCount > 0 && <div className="finance-calendar-earlier"><button type="button" aria-expanded={showEarlier} onClick={() => setShowEarlier(value => !value)}>{showEarlier ? 'Hide' : 'Show'} earlier days ({earlierCount})</button></div>}
      {visibleDays.length > 0 ? visibleDays.map(day => {
        const plannedPreview = day.planned.map(tx => ({ label:(tx.forecastLabel||'') + (tx.vendorName && tx.vendorName !== 'Unassigned' ? `${tx.vendorName} · ${transactionDescription(tx)}` : transactionDescription(tx)), amount:Number(tx.amount || 0), direction:tx.type }))
        const {groups,individual}=cashDayGroups(day.bank,day.planned.length)
        const namedBankTransactions = individual.filter(transaction => transactionDescription(transaction))
        const bankPreview = namedBankTransactions.map(transaction => {
          const label = transactionDescription(transaction)
          const tags = [transaction?.pending ? 'Pending' : 'Posted', isTransferTransaction(transaction) ? 'Transfer' : ''].filter(Boolean)
          return label ? `${tags.join(' · ')} · ${label}` : ''
        }).filter(Boolean)
        const selected = day.key === selectedDay
        const dateLabel = new Date(`${day.key}T12:00:00`).toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' })
        const plannedNetLabel = `${day.plannedNet >= 0 ? 'plus' : 'minus'} ${fmtMoney(Math.abs(day.plannedNet))}`
        const balanceKind = day.balanceIsRecorded ? 'User-recorded ending balance' : day.balanceIsReconstructed
          ? 'Estimated cash including pending holds'
          : day.key < todayKey
            ? 'Past balance unavailable'
            : day.key === todayKey
              ? 'Projected after today’s activity'
              : todayPlanUnresolved
                ? 'Forecast balance · payments need confirmation'
                : 'Forecast balance'
        const pendingSummary = day.pendingBankCount
          ? ` ${day.pendingBankCount} pending authorization${day.pendingBankCount === 1 ? '' : 's'}; pending movement ${day.pendingNet >= 0 ? 'plus' : 'minus'} ${fmtMoney(Math.abs(day.pendingNet))}, shown separately and not counted as posted.`
          : ''
        const bankSummary = showBankActivity
          ? ` ${day.bank.length} bank transaction${day.bank.length === 1 ? '' : 's'}: ${day.postedBankCount} posted and ${day.pendingBankCount} pending; posted balance movement including transfers ${day.bankNet >= 0 ? 'plus' : 'minus'} ${fmtMoney(Math.abs(day.bankNet))}.${pendingSummary}`
          : ''
        const rowLabel = `${dateLabel}. ${day.planned.length} planned item${day.planned.length === 1 ? '' : 's'}; planned net ${plannedNetLabel}.${bankSummary}${day.balance !== undefined ? ` ${balanceKind}: ${fmtMoney(day.balance)}.` : ''} ${selected ? 'Close' : 'Open'} cash forecast details.`
        return (
          <div
            role="button" tabIndex={0} data-agenda-date={day.key}
            onKeyDown={event=>{if(event.target===event.currentTarget&&(event.key==='Enter'||event.key===' ')){event.preventDefault();onSelectDay(selected?null:day.key)}}}
            key={day.key}
            className={selected ? 'is-selected' : ''}
            onClick={() => {
              pendingDetailFocusRef.current = !selected
              onSelectDay(selected ? null : day.key)
            }}
            aria-label={rowLabel}
            aria-expanded={selected}
            aria-controls={detailId}
          >
            <span className="finance-calendar-agenda-date">
              <strong>{new Date(`${day.key}T12:00:00`).toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' })}</strong>
              <small>{day.key === todayKey ? 'Today · ' : ''}{day.planned.length} scheduled item{day.planned.length === 1 ? '' : 's'}{showBankActivity ? ` · ${day.bank.length} bank transaction${day.bank.length === 1 ? '' : 's'}` : ''}</small>
            </span>
            {day.balance !== undefined && (
              <span className="finance-calendar-agenda-values" title={`Balance anchor: ${balanceSource}`}>
                {day.currentBalance !== undefined && <small>{balanceVerifiedLive ? 'Current bank balance' : 'Last saved bank balance'}: {fmtMoney(day.currentBalance)}</small>}
                <small title={balanceKind}>Ending balance</small>
                {onEditBalance ? <button type="button" className="finance-ending-balance-edit" aria-label={`Edit ending balance for ${day.key}`} onClick={event=>{event.stopPropagation();onEditBalance(day.key)}}>{fmtMoney(day.balance)}</button> : <strong>{fmtMoney(day.balance)}</strong>}
              </span>
            )}
            <span className="finance-calendar-agenda-activity">
              {day.key < todayKey && !day.balanceIsReconstructed && !day.balanceIsRecorded && <small>Past bank balance unavailable from the current bank data.</small>}
              {!showBankActivity && day.key <= todayKey && <small>Bank transactions are hidden. Use “Show bank activity” above to compare.</small>}
              {day.planned.length > 0 && (
                <span className="finance-calendar-agenda-group finance-calendar-agenda-group--planned">
                  <span className="finance-calendar-agenda-group-heading">
                    <small>{day.key < todayKey ? 'Was scheduled' : 'Scheduled'}</small>
                    <strong>Net {day.plannedNet >= 0 ? '+' : '−'}{fmtMoney(Math.abs(day.plannedNet))}</strong>
                  </span>
                  <span className="finance-calendar-agenda-preview">
                    {plannedPreview.map((item, index) => <span className="finance-calendar-agenda-item" key={index}><span>{item.label}</span><strong>{item.direction === 'income' ? '+' : item.direction === 'transfer' ? '' : '−'}{fmtMoney(Math.abs(item.amount))}</strong></span>)}
                    {day.planned.length > plannedPreview.length && <small>+{day.planned.length - plannedPreview.length} more scheduled · tap for details</small>}
                    {day.key <= todayKey && <small>Scheduled does not mean paid or received.</small>}
                  </span>
                </span>
              )}
              {showBankActivity && day.bank.length > 0 && (
                <span className="finance-calendar-agenda-group finance-calendar-agenda-group--bank">
                  <span className="finance-calendar-agenda-group-heading">
                    <small>Bank activity · {day.postedBankCount} posted{day.pendingBankCount ? ` · ${day.pendingBankCount} pending` : ''}</small>
                    <strong>Posted movement {day.bankNet >= 0 ? '+' : '−'}{fmtMoney(Math.abs(day.bankNet))}</strong>
                  </span>
                  <span className="finance-calendar-agenda-preview">
                    {day.pendingBankCount > 0 && <small>Pending authorizations {day.pendingNet >= 0 ? '+' : '−'}{fmtMoney(Math.abs(day.pendingNet))} · excluded from posted movement</small>}
                    {groups.map(group=><CashDayGroup key={group.key} group={group} date={day.key} {...groupActions}/>)}
                    {bankPreview.map((label, index) => <small key={`${label}-${index}`}>{label}</small>)}
                    {individual.length > bankPreview.length && <small>+{individual.length - bankPreview.length} more bank transactions</small>}
                  </span>
                </span>
              )}
              {day.planned.length === 0 && (!showBankActivity || day.bank.length === 0) && <small className="finance-calendar-agenda-no-activity">No scheduled activity</small>}
              <small className="finance-calendar-day-link">{selected ? 'Close' : 'View'} day details →</small>
            </span>
          </div>
        )
      }) : (
        <div className="finance-calendar-agenda-empty">No planned or bank activity for this month.</div>
      )}
    </div>
  )
}
