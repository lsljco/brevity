import { readCachedRecord } from './bankCache.js'
import {useEffect,useMemo,useState} from 'react'
import {dailyFinancialBrief} from '../finance/dailyFinancialBrief.js'
import {loadFinanceData} from '../finance/financeData.js'
import {FINANCE_REFRESH_EVENT,FINANCE_STORAGE_KEY,PLAID_ACTUALS_KEY,readLatestBalanceRefreshStatus,readTransactionFreshness} from '../finance/financeRefresh.js'
import {getHouseholdDateTimeLabel} from '../finance/financeTime.js'
import {SHARED_STATE_EVENT} from './sharedState.js'
import './TodayFinanceBrief.css'
import {nextHomeBill} from '../homehq/nextHomeBill.js'
const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value)

function readSnapshot() {
  try {
    const loaded = loadFinanceData(localStorage, FINANCE_STORAGE_KEY)
    const actuals = JSON.parse(readCachedRecord(localStorage, PLAID_ACTUALS_KEY) || 'null')
    return { data:loaded.data, actuals, balanceStatus:readLatestBalanceRefreshStatus(), transactionStatus:readTransactionFreshness(localStorage) }
  } catch { return { data:null, actuals:null, balanceStatus:{status:'unknown'}, transactionStatus:{status:'unknown'} } }
}

export default function TodayFinanceBrief({ date, finance = {}, canViewFinance = false, onOpenFinance, compact = false, home = false }) {
  const [snapshot, setSnapshot] = useState(() => canViewFinance ? readSnapshot() : null)
  useEffect(() => {
    if (!canViewFinance) return undefined
    const refresh = event => {
      if (event?.type === 'storage' && ![FINANCE_STORAGE_KEY, PLAID_ACTUALS_KEY].includes(event.key)) return
      if (event?.type === SHARED_STATE_EVENT && !event.detail?.keys?.some(key=>[FINANCE_STORAGE_KEY,PLAID_ACTUALS_KEY].includes(key))) return
      setSnapshot(readSnapshot())
    }
    refresh()
    window.addEventListener(FINANCE_REFRESH_EVENT, refresh)
    window.addEventListener(SHARED_STATE_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => { window.removeEventListener(FINANCE_REFRESH_EVENT, refresh); window.removeEventListener(SHARED_STATE_EVENT, refresh); window.removeEventListener('storage', refresh) }
  }, [canViewFinance])
  const model = useMemo(() => canViewFinance ? dailyFinancialBrief({date,finance:snapshot?.data,actuals:snapshot?.actuals,updatedAt:snapshot?.balanceStatus?.checkedAt,plan:{finance}}) : null,[date,snapshot,canViewFinance,finance])
  if (home) {
    if (!canViewFinance) return null
    const next=nextHomeBill(snapshot?.data,date,model.bills)
    return <section className="home-financial" aria-label="Financial Snapshot"><div><h2>Financial Snapshot</h2><small>{readLatestBalanceRefreshStatus().status==='fresh'&&model.updatedAt?`Bank checked · ${getHouseholdDateTimeLabel(new Date(model.updatedAt))}`:'Saved balances · freshness unverified'}</small><small>Current balances can differ from bank available cash shown in Finance because of holds and availability adjustments.</small></div>{[['Operating cash · bank current',model.operatingBalance],['Savings · bank current',model.savingsBalance]].map(([label,value])=><div key={label}><span className="home-eyebrow">{label}</span><strong className={value===null?'home-balance-unavailable':undefined}>{value===null?'Unavailable':money(value)}</strong></div>)}<small className="home-next-bill">{next?`Next scheduled bill · ${next.title} · ${next.date} · ${Number.isFinite(next.amount)?money(next.amount):'Amount unavailable'}`:'No scheduled bills in the next 31 days'}</small><button onClick={()=>onOpenFinance?.('finance')} aria-label="Open financial snapshot">↗</button></section>
  }
  if (compact) {
    if (!canViewFinance) return null
    const knownAmounts = model.bills.every(item=>Number.isFinite(item.amount))
    return <section className="today-bills-glance" aria-label="Bills due on selected day"><header><h2>Bills due · {date}</h2><p>{!snapshot?.data?'Financial records unavailable':model.bills.length?`${model.bills.length} due${knownAmounts?` · ${money(model.bills.reduce((total,item)=>total+item.amount,0))}`:''}`:'No bills recorded for this day'}</p></header><ul>{model.bills.map(item=><li key={item.id}><strong>{item.title} · {Number.isFinite(item.amount)?money(item.amount):'Amount unavailable'}</strong><span>{item.status==='Expected'?'Scheduled · payment not confirmed':item.status}</span></li>)}</ul><button type="button" onClick={()=>onOpenFinance?.('finance')}>Review Finance</button></section>
  }
  return <section className="today-section today-finance-brief" data-pillar="finance" aria-label="Pillar 6 Finance"><div className="today-section-heading"><div><span>Pillar 6 · Finance</span><h2>Balances &amp; today’s cash flow</h2></div><button onClick={()=>onOpenFinance?.('finance')}>Open Finance</button></div>
  {!canViewFinance?<p className="today-finance-restricted">Financial details require your existing Finance permission.</p>:<>
   <div className="today-finance-metrics today-cash-accounts">{[['Operating',model.operatingBalance,model.projectedOperatingMonthEnd],['Savings',model.savingsBalance,model.projectedSavingsMonthEnd]].map(([label,balance,projected])=><article key={label}><h3>{label}</h3><span>Current bank balance</span><strong>{balance===null?'Unavailable':money(balance)}</strong><span>Projected month end · {model.endingDate}</span><strong>{projected===null?'Unavailable':money(projected)}</strong></article>)}</div>
   <div className="today-finance-details">{[['Bills due today',model.bills],['Income expected today',model.income]].map(([label,rows])=><div key={label}><h3>{label}</h3>{rows.length?<ul>{rows.map(item=><li key={item.id}><span>{item.title}<em> · {item.status}</em></span><strong>{Number.isFinite(item.amount)?money(item.amount):'Amount unavailable'}</strong></li>)}</ul>:<p>{snapshot?.data?'None recorded for this day.':'Financial records are unavailable.'}</p>}</div>)}</div>
   <small>{model.updatedAt?`Stored balances updated ${getHouseholdDateTimeLabel(new Date(model.updatedAt))}.`:'Balance update time is unavailable.'} Projections include pending and unmatched scheduled activity. Expected income and bills are not proof of receipt or payment.</small>
   {model.alerts.length>0&&<details><summary>Financial data notes · {model.alerts.length}</summary>{model.alerts.map(item=><p key={item}>{item}</p>)}</details>}
  </>}
  </section>
}
