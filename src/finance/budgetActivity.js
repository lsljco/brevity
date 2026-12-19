import {transferRoute} from './cashSourceIdentity.js'
import {buildUniquePlaidAccountMap} from './calendarSemantics.js'

// Pay from the operating budget at funding. Receiving the money and using
// the funded account are still separate bank records in the cash ledger.
export function markBudgetActivity(rows,accounts){
 const links=buildUniquePlaidAccountMap(accounts)
 const operating=accounts.filter(a=>/^operating(?: account)?$/i.test(a.name||''))
 const grocery=accounts.filter(a=>/^grocer(?:y|ies)(?: account)?$/i.test(a.name||''))
 const uniqueEnd=(a,end)=>a.mask&&String(a.mask).endsWith(end)&&accounts.filter(v=>String(v.mask||'').endsWith(end)).length===1
 return rows.map(t=>{
  const acct=links[t.accountId]
  if(!acct)return t
  const tag=t.tags?.find?.(x=>/^Budget month \d{4}-(0[1-9]|1[0-2])$/.test(x))
  const month=tag?.slice(-7)
  if(t._reviewedBudgetMonth&&month&&!t.pending&&t.amount>0&&month<t.date?.slice(0,7))return {...t,budgetPeriod:month}
  if(operating.length!==1||grocery.length!==1)return t
  const origin=operating[0],destination=grocery[0]
  if(acct===destination.id&&t.amount>0&&!transferRoute(t))return {...t,fundedAccountPurchase:true}
  if(acct!==origin.id||!(t.amount>0)||t.managementCategory)return t
  const route=transferRoute(t)
  if(!route||!uniqueEnd(origin,route.from)||!uniqueEnd(destination,route.to))return t
  return {...t,groceryFunding:true,category:'Groceries',_categoryResolved:true}
 })
}

export function budgetActivity(rows=[]){
 return rows.filter(t=>!t.fundedAccountPurchase).map(t=>{
  if(t.groceryFunding)return {...t,_budgetFunding:true,type:'expense',category:'Groceries',_categoryResolved:true}
  if(t.budgetPeriod&&!t.bankPostingDate){
   const [y,m]=t.budgetPeriod.split('-').map(Number)
   return {...t,bankPostingDate:t.date,date:new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)}
  }
  return t
 })
}
