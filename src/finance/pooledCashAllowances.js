import {budgetActivity} from './budgetActivity.js'
import {isCategoryAllowancePlan} from './categoryAllowancePlans.js'
import {transactionOccurrencesForRange} from './monthlyCashFlow.js'
import {budgetCategoryForTransaction,isTransferTransaction} from './reportingData.js'
import {buildUniquePlaidAccountMap} from './calendarSemantics.js'
import {planCategory} from './financeIdentity.js'
const cents=v=>Math.round(Number(v||0)*100)
const key=(acct,month,category)=>JSON.stringify([acct,month,category.toLowerCase()])
const poolCategory=p=>planCategory(p)||p.cat||p.name

// Reserve the unspent portion in chronological order, including when the visible
// projection starts mid-month. Never apply one purchase to two pools.
export function applyPooledCashAllowances(projection,{accounts,scheduled,actuals,budget={},today,explicitGroups=new Set()}) {
 const plans=scheduled.filter(p=>isCategoryAllowancePlan(p)&&!p.reconciliation&&accounts.some(a=>a.id===p.acct))
 if(!plans.length)return projection
 const links=buildUniquePlaidAccountMap(accounts)
 const months=new Set([...projection.keys()].map(d=>d.slice(0,7)).filter(m=>m<=today.slice(0,7)))
 const groups=new Map(),bills=new Set()
 for(const point of projection.values())for(const r of point.realization||[])
   for(const s of r.statuses)if(s.actualId)bills.add(s.actualId)
 for(const month of months)for(const p of plans){
   const category=poolCategory(p)
   if([p.cat,category].some(c=>explicitGroups.has(p.acct+'|'+c)||Object.values(budget.categoryLimits||{}).some(e=>e.accountId===p.acct&&e.category===c&&e.month===month)))continue
   const k=key(p.acct,month,category)
   const g=groups.get(k)||{occurrences:[],spent:0,ids:[]}
   const to=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10)
   for(const o of transactionOccurrencesForRange(p,{from:month+'-01',to}))g.occurrences.push({...o,id:p.id})
   if(g.occurrences.length)groups.set(k,g)
 }
 const unique=[...new Map(budgetActivity(actuals).filter(t=>t.id&&!t._deleted&&t.date<=today).map(t=>[t.id,t])).values()]
 const replaced=new Set(unique.filter(t=>!t.pending).map(t=>t.pendingTransactionId).filter(Boolean))
 for(const t of unique){
   const acct=links[t.accountId],month=t.date.slice(0,7)
   if(!acct||!(Number(t.amount)>0)||!Number.isFinite(+t.amount)||t.type==='transfer'||isTransferTransaction(t)||t.pending&&replaced.has(t.id)||bills.has(t.id))continue
   const raw=String(t.category||t.cat||'').replaceAll('_',' ').trim()
   const category=/^(groceries|grocery|food and drink groceries)$/i.test(raw)?'Groceries':
    /^(gas\s*\/\s*fuel|gasoline|fuel|gas station|transportation gas)$/i.test(raw)?'Gas/Fuel':raw
   const broad=budgetCategoryForTransaction({...t,pending:false})
   const group=groups.get(key(acct,month,category))||broad&&groups.get(key(acct,month,broad))
   if(group){group.spent+=cents(t.amount);group.ids.push(t.id)}
 }
 const allocated=new Map()
 for(const g of groups.values()){
   for(const o of g.occurrences.sort((a,b)=>a.date.localeCompare(b.date))){
     const used=Math.min(g.spent,cents(o.amount))
     g.spent-=used
     allocated.set(o.date+':'+o.id,{used,ids:g.ids})
   }
 }
 let offset=0
 for(const [date,point] of projection){
   let adjustment=0
   const realization=(point.realization||[]).map(r=>{
     const allocation=allocated.get(date+':'+r.id)
     if(!allocation||r.statuses.some(s=>s.actualId))return r
     const {used,ids}=allocation
     const delta=Math.min(0,cents(r.delta)+used)
     adjustment+=delta-cents(r.delta)
     return {...r,delta:delta/100,statuses:[{status:'category-allowance',consumedAmount:used/100}],categoryAllowance:true,allowanceIds:ids}
   })
   if(date<today){projection.set(date,{...point,realization});continue}
   offset+=adjustment
   projection.set(date,{...point,realization,remainingDelta:(cents(point.remainingDelta)+adjustment)/100,bal:(cents(point.bal)+offset)/100})
 }
 return projection
}
