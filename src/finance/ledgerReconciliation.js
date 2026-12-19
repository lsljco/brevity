import {transferRoute,mortgageFundingMatches} from './cashSourceIdentity.js'
import {buildUniquePlaidAccountMap,cashForecastScope} from './calendarSemantics.js'
import {matchForecastActivity} from './dashboardMonthOutlook.js'
import {meetingBudgetActual} from './meetingBudgetActual.js'
import {isTransferTransaction,isRealizedIncomeTransaction} from './reportingData.js'

const cents=v=>Math.round(100*Number(v))
const money=v=>'$'+(Math.abs(v)/100).toFixed(2)
const norm=v=>String(v||'').trim().toLowerCase()
const unique=rows=>{
 const byId=new Map(rows.filter(t=>t?.id&&!t._deleted).map(t=>[t.id,t]))
 const replaced=new Set([...byId.values()].filter(t=>!t.pending).map(t=>t.pendingTransactionId).filter(Boolean))
 return [...byId.values()].filter(t=>!t.pending||!replaced.has(t.id))
}

// Balance repeated equal transfers as a group. Do not manufacture individual
// pairings when multiple identical entries have the same posting date.
export function balancedTransfers(accounts,rows){
 const links=buildUniquePlaidAccountMap(accounts),groups=new Map(),result=new Set()
 for(const t of unique(rows)){
  const route=transferRoute(t),amount=cents(t.amount)
  if(!route||!amount||!Number.isFinite(amount)||!t.date||!isTransferTransaction(t))continue
  const endpoints=[route.from,route.to].map(s=>accounts.filter(a=>a.mask&&String(a.mask).endsWith(s)))
  if(endpoints.some(a=>a.length!==1))continue
  const [from,to]=endpoints.map(a=>a[0])
  if(from.id===to.id||links[t.accountId]!== (amount>0?from:to).id)continue
  const key=JSON.stringify([from.id,to.id,t.date,Math.abs(amount),!!t.pending])
  const group=groups.get(key)||{net:0,ids:[]}
  group.net+=amount;group.ids.push(t.id);groups.set(key,group)
 }
 for(const group of groups.values())if(group.net===0)for(const id of group.ids)result.add(id)
 return result
}

export function reconcileLedgerRows({accounts,scheduled,actuals,rows,budget={},today,accountingCategories=[]}){
 const ledger=unique(actuals.filter(t=>t.date&&t.date<=today))
 const active=new Set(ledger.map(t=>t.id))
 const paired=balancedTransfers(accounts,ledger)
 const links=buildUniquePlaidAccountMap(accounts)
 const byId=new Map(accounts.map(a=>[a.id,a]))
 const months=new Set(rows.map(t=>t.date?.slice(0,7)).filter(m=>m&&m<=today.slice(0,7)))
 const funding=new Map(),forecasts=new Map(),targets=new Map(),details=new Map(),budgeted=new Set()
 const cash=cashForecastScope(accounts,scheduled)
 const key=(id,m,d,c)=>JSON.stringify([id,m,d,norm(c)])
 if(months.size){
  const from=[...months].sort()[0]+'-01'
  const end=new Date(Date.UTC(+today.slice(0,4),+today.slice(5,7),0)).toISOString().slice(0,10)
  const {forecast,servicePlans}=matchForecastActivity({accounts:cash.accounts,scheduled:cash.transactions,actuals:ledger,from,end,today,budget})
  for(const [date,point] of forecast)for(const r of point.realization||[]){
   for(const status of r.statuses)if(status.actualId){
    const delta=Math.abs(cents(status.actualAmount))-Math.abs(cents(status.plannedAmount))
    const note=status.status==='partial'?'Partial · '+money(r.delta*100)+' open':status.status==='pending'?'Pending match':'Forecast match'
    forecasts.set(status.actualId,note+' · '+r.name+' · '+date+(delta&&Number.isFinite(delta)?' · '+money(delta)+(delta<0?' below':' above')+' plan':''))
   }
  }
  for(const [id,plan] of servicePlans)forecasts.set(id,'Forecast match · '+scheduled.find(p=>p.id===plan)?.name)
  // The combined cash projection keeps the lender obligation open when both
  // bank legs are in scope. The origin can still have funded that obligation.
  for(const origin of cash.accounts){
   const plans=cash.transactions.filter(p=>p.acct===origin.id&&p.type==='expense'&&/\b(?:mortgage|heloc)\b/i.test(p.name||''))
   if(!plans.length)continue
   const debits=ledger.filter(t=>links[t.accountId]===origin.id&&t.amount>0&&paired.has(t.id)&&plans.some(p=>mortgageFundingMatches(p,t)))
   if(!debits.length)continue
   const single=matchForecastActivity({accounts:[origin],scheduled:cash.transactions.filter(p=>p.acct===origin.id),actuals:ledger,from,end,today,budget})
   const candidates=new Set(debits.map(t=>t.id))
   for(const [date,point] of single.forecast)for(const r of point.realization||[]){
    for(const leg of r.statuses)if(candidates.has(leg.actualId)){
     const tx=debits.find(t=>t.id===leg.actualId)
     funding.set(tx.id,(tx.pending?'Pending funding':'Funding transferred')+' · '+r.name+' · '+date+' · verify lender payment')
    }
   }
  }
  for(const month of months)for(const a of accounts){
   const plans=scheduled.filter(p=>p.acct===a.id)
   if(!plans.length&&!Object.values(budget.categoryLimits||{}).some(l=>l.accountId===a.id)&&!Object.values(budget.lines||{}).some(l=>l.accountId===a.id))continue
   const bank=ledger.filter(t=>links[t.accountId]===a.id)
   if(!bank.some(t=>t.date.startsWith(month)))continue
   const model=meetingBudgetActual({accounts:[a],scheduled:plans,actuals:bank,budget,accountingCategories},month,today)
   for(const r of model.rows)if(r.budget>0){
    const remaining=cents(r.budget)-cents(r.posted)
    targets.set(key(a.id,month,r.direction,r.category),money(cents(r.posted))+' posted of '+money(cents(r.budget))+(remaining<0?' · '+money(remaining)+' over':''))
   }
  }
 }
 for(const t of rows){
  const a=byId.get(links[t.accountId]),match=forecasts.get(t.id)
  const direction=Number(t.amount)<0?'income':'expense'
  const category=t.managementCategory||t.category||t.cat
  const target=targets.get(key(a?.id,t.date?.slice(0,7),direction,category))
  let label,review=false
  if(!active.has(t.id)){label='Excluded · inactive record'}
  else if(!a){label='Review account';review=true}
  else if(t.budgetPeriod){
   label='Budget month '+t.budgetPeriod+' · posted '+t.date
  }else if(t.fundedAccountPurchase){
   label='Purchase detail · budget counted at funding'
  }else if(isTransferTransaction(t)||t.type==='transfer'){
   label=paired.has(t.id)?'Balanced transfer':'Transfer · verify counterpart'
   if(t.groceryFunding){
    label+=' · Grocery funding'+(target?' · '+target:'')
    if(target)budgeted.add(t.id)
   }
   if(funding.has(t.id)){label+=' · '+funding.get(t.id);budgeted.add(t.id)}
   else if(match)label+=' · '+match
   if(transferRoute(t)&&!paired.has(t.id))review=true
  }else if(!category||/^(uncategorized|other|unknown)$/i.test(category)||(t._ruleCategoryConflict&&!t._acceptedCategory&&t._categorySource!=='reviewed')){
   label='Review category';review=true
  }else if(!Number(t.amount)){label='No cash impact'}
  else if(direction==='income'&&!t.pending&&!isRealizedIncomeTransaction(t))label='Other credit'
  else if(target){
   label=(match||'Category only')+' · '+target
   if(t.pending)label+=' · hold excluded from posted'
   budgeted.add(t.id)
  }else label=match||'No account budget'
  if(match&&active.has(t.id)&&a)budgeted.add(t.id)
  if(match?.startsWith('Partial'))review=true
  details.set(t.id,{label,review,account:a?.name||'Unknown account',paired:paired.has(t.id),funding:funding.has(t.id),match})
 }
 return {details,budgeted}
}
