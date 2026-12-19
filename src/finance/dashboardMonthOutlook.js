import {transfersCrossingCashScope} from './cashSourceIdentity.js'
import {transactionOccurrencesForRange} from './monthlyCashFlow.js'
import {buildOutstandingCashForecast} from './outstandingCashForecast.js'
import {isRealizedIncomeTransaction,isTransferTransaction} from './reportingData.js'
import {buildUniquePlaidAccountMap} from './calendarSemantics.js'
const round=n=>Math.round(n*100)/100
// A bank may describe the provider while the schedule describes the service.
// Only annotate a unique posted debit and an unresolved past expense. Never
// rewrite bank data or use this fallback to reduce future cash commitments.
function sameService(plan, transaction) {
 const title = String(plan.name || '').toLowerCase().replace(/['’]/g,'')
 const merchant = String(transaction.name || transaction.merchant_name || '').toLowerCase().replace(/['’]/g,'')
 if (/\binsurance\b/.test(title) && /\binsurance\b/.test(merchant)) {
   const policy = /\b(auto|car|homeowners?|home|umbrella|life|health|dental|renters?)\b/
   const kind = text => text.match(policy)?.[0].replace(/^homeowners?$/, 'home').replace(/^car$/, 'auto')
   if (kind(merchant)) return kind(merchant) === kind(title)
   return kind(title) === 'home' && /^travelers insurance$/.test(merchant)
 }
 return /\blife\s*time fitness\b/.test(title) && /\blife\s*time\b/.test(merchant)
}

export function matchForecastActivity({accounts,scheduled,actuals,from,end,today,budget}){
 const links=buildUniquePlaidAccountMap(accounts),days=(a,b)=>Math.ceil((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/86400000)
 const scoped=[...new Map(actuals.filter(t=>t.id&&links[t.accountId]&&!t._deleted&&Number.isFinite(Number(t.amount))&&t.date<=today).map(t=>[t.id,t])).values()],superseded=new Set(scoped.filter(t=>!t.pending).map(t=>t.pendingTransactionId).filter(Boolean)),active=scoped.filter(t=>!t.pending||!superseded.has(t.id)),bank=active.filter(t=>t.type!=='transfer'&&!isTransferTransaction(t)),plans=scheduled.filter(t=>t.type!=='transfer'&&!isTransferTransaction(t))
 const forecast=buildOutstandingCashForecast(accounts,plans,scoped,{today,budget,days:Math.max(1,days(end,today)+7),pastDays:Math.max(14,days(today,from)+7),reconcile:true})
 // Read matches before filtering by occurrence date. A paycheck can arrive in the prior month.
 const budgetedIds = new Set()
 for (const point of forecast.values()) {
   for (const occurrence of point.realization || []) {
     for(const id of occurrence.allowanceIds||[])budgetedIds.add(id)
     for (const leg of occurrence.statuses) {
       if (leg.actualId) budgetedIds.add(leg.actualId)
     }
   }
 }
 // Named transfers that fulfill a schedule item are cash movement for this
 // account selection. The original records remain transfers in the ledger.
 const scopeTransfers = transfersCrossingCashScope(accounts,active)
 for(const t of active)if(t.groceryFunding&&scopeTransfers.has(t.id))budgetedIds.add(t.id)
 const plannedFunding = active.filter(t=>isTransferTransaction(t)&&scopeTransfers.has(t.id)&&budgetedIds.has(t.id))
 const serviceMatches = new Set(),servicePlans=new Map()
 for (const [date,point] of forecast) {
   if (date < from || date >= today || date > end) continue
   const expenses = (point.realization || []).filter(r => r.delta < 0)
   for (const r of expenses) {
     const plan = point.txns.find(t => t.id === r.id)
     if (!plan || plan.type !== 'expense' || plan.reconciliation || Math.round(plan.amount * 100) !== Math.round(-r.delta * 100)) continue
     const sameDebit = t => links[t.accountId] === plan.acct && t.date === date && Math.round(t.amount * 100) === Math.round(-r.delta * 100)
     const matches = bank.filter(sameDebit)
     if (matches.length !== 1 || matches[0].pending || budgetedIds.has(matches[0].id)) continue
     if (point.txns.filter(t => t.type === 'expense' && t.acct === plan.acct && Math.round(t.amount * 100) === Math.round(-r.delta * 100)).length !== 1) continue
     if (!sameService(plan,matches[0])) continue
     budgetedIds.add(matches[0].id)
     serviceMatches.add(r)
     servicePlans.set(matches[0].id,plan.id)
   }
 }
 return {forecast,bank,plannedFunding,budgetedIds,serviceMatches,servicePlans}
}

// Match against all bank activity, even when search or pagination hides a competing debit.
export function ledgerBudgetedIds({accounts,scheduled,actuals,from,today}) {
 if (!from || from > today) return new Set()
 const end = monthEnd(today.slice(0,7))
 const {bank,plannedFunding,budgetedIds} = matchForecastActivity({accounts,scheduled,actuals,from,end,today})
 return new Set([...bank,...plannedFunding].filter(t=>budgetedIds.has(t.id)).map(t=>t.id))
}

const monthEnd = month => new Date(Date.UTC(+month.slice(0,4),+month.slice(5,7),0)).toISOString().slice(0,10)

export function dashboardMonthOutlook({accounts=[],scheduled=[],actuals=[],month,today,projection,budget,ledger}){
 const from=month+'-01',end=monthEnd(month),cutoff=end<today?end:today
 const {forecast,bank,plannedFunding,budgetedIds,serviceMatches}=matchForecastActivity({accounts,scheduled,actuals,from,end,today,budget})
 const activity=[...bank,...plannedFunding.map(t=>({...t,plannedFunding:true}))]
 // In all-account actuals use the same posted universe as Transactions. Never
 // attach unlinked rows to a particular cash balance or projected account.
 const visible=ledger ? [...new Map(ledger.filter(t=>t.id&&!t._deleted&&!t.pending&&Number.isFinite(Number(t.amount))&&
   t.type!=='transfer'&&!isTransferTransaction(t)&&(Number(t.amount)>0||isRealizedIncomeTransaction(t))).map(t=>[t.id,t])).values()] : activity
 const posted=visible.filter(t=>!t.pending&&t.date>=from&&t.date<=cutoff)
 const pending=activity.filter(t=>t.pending&&t.date>=from&&t.date<=cutoff)
 const sum=(rows,positive)=>round(rows.filter(t=>positive?Number(t.amount)<0:Number(t.amount)>=0).reduce((n,t)=>n+Math.abs(Number(t.amount)),0))
 const actual={income:sum(posted,true),expense:sum(posted,false)};actual.net=round(actual.income-actual.expense)
 const remaining={income:0,expense:0},original={income:0,expense:0},expected=[],overdue=[],planRows=[]
 const accountIds=new Set(accounts.map(account=>account.id))
 for (const plan of scheduled) {
   if (!accountIds.has(plan.acct) || !['income','expense'].includes(plan.type)) continue
   for (const {date, amount} of transactionOccurrencesForRange(plan,{from,to:end})) {
     original[plan.type]+=amount
     planRows.push({date,name:plan.name,delta:plan.type==='income'?amount:-amount,status:'Planned',budgeted:true})
   }
 }
 for(const [date,p] of forecast){if(date<from||date>end||end<today)continue
 for (const r of p.realization || []) {
   if (!r.delta || serviceMatches.has(r) || (r.categoryAllowance && date<today)) continue
   const partial=r.statuses.some(s=>s.status==='partial')
   const row = { date, name:partial?r.name+' (partial payment, verify balance)':r.name, delta:r.delta }
   // A missed date alone cannot establish another debit or credit.
   if (date < today) {
     overdue.push({ ...row, status:'Overdue · unconfirmed' })
     continue
   }
   expected.push({ ...row, status:'Expected', budgeted:true })
   remaining[r.delta > 0 ? 'income' : 'expense'] += Math.abs(r.delta)
 }
 }
 if(end>=today)for(const t of pending){remaining[Number(t.amount)<0?'income':'expense']+=Math.abs(Number(t.amount));expected.push({date:t.date,name:t.name||t.merchant_name,delta:-Number(t.amount),status:t.plannedFunding?'Pending · funding transfer':'Pending',budgeted:budgetedIds.has(t.id)})}
 for(const totals of [remaining,original]){totals.income=round(totals.income);totals.expense=round(totals.expense);totals.net=round(totals.income-totals.expense)}
 const outlook={income:round(actual.income+remaining.income),expense:round(actual.expense+remaining.expense),net:round(actual.net+remaining.net)}
 const current=accounts.reduce((n,a)=>n+Number(a.plaidAvailableBalance??a.plaidCurrentBalance??a.balance??0),0)
 // Keep the canonical balance: historical unmatched plans are not new cash activity.
 const projectedEnd=(projection||forecast).get(end)?.bal
 const endBalance=month===today.slice(0,7)&&accounts.length&&Number.isFinite(projectedEnd)?projectedEnd:null
 const overdueNet=round(overdue.reduce((sum,row)=>sum+row.delta,0))
 const endBalanceProvisional=Number.isFinite(endBalance)&&overdue.length>0
 return {from,end,cutoff,actual,remaining,original,outlook,posted:posted.map(t=>({...t,budgeted:budgetedIds.has(t.id)})),expected,planRows,overdue,overdueNet,current:round(current),endBalance,endBalanceProvisional}
}
export function outlookSeries(model,today){
 const points=[],start=new Date(model.from+'T12:00:00Z'),finish=new Date(model.end+'T12:00:00Z');let actual=0,expected=0
 for(let d=start;d<=finish;d.setUTCDate(d.getUTCDate()+1)){const date=d.toISOString().slice(0,10);actual+=model.posted.filter(t=>t.date===date).reduce((n,t)=>n-Number(t.amount),0);expected+=model.expected.filter(t=>t.date===date).reduce((n,t)=>n+t.delta,0);points.push({date,actual:round(actual),outlook:round(actual+expected)})}
 return points
}
