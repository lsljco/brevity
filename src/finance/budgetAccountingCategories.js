import {resolveCategory,storedCategoryCatalog} from './categoryCatalog.js'
import {buildOutstandingCashForecast} from './outstandingCashForecast.js'
import {isTransferTransaction} from './reportingData.js'

const words=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()

export function accountingBudgetSources(data,through){
 const catalog=data.categoryCatalog||storedCategoryCatalog()
 const actuals=(data.actuals||[]).map(tx=>{
  const category=resolveCategory(tx.managementCategory||tx.category||tx.cat||'Uncategorized',catalog)
  return {...tx,reportCategory:category}
 })
 const scheduled=data.scheduled||[]
 const historyStart=new Date(Date.parse(through+'T12:00:00Z')-69*86400000).toISOString().slice(0,10)
 const history=actuals.filter(tx=>tx.id&&!tx.pending&&!tx._deleted&&tx.date>=historyStart&&tx.date<=through&&!isTransferTransaction(tx)&&tx.reportCategory!=='Uncategorized')
 const bank=new Map(history.map(tx=>[tx.id,tx]))
 const forecast=buildOutstandingCashForecast(data.accounts||[],scheduled,history,{today:through,days:7,pastDays:62,reconcile:true})
 const matches=new Map()
 for(const point of forecast.values())for(const occurrence of point.realization||[]){
  for(const status of occurrence.statuses){
   const tx=bank.get(status.actualId)
   if(status.status!=='posted'||!tx)continue
   if(!matches.has(occurrence.id))matches.set(occurrence.id,new Set())
   matches.get(occurrence.id).add(tx.reportCategory)
  }
 }
 const categories=new Set([...catalog.filter(c=>c.enabled!==false).map(c=>c.name),...history.map(tx=>tx.reportCategory)])
 const plans=scheduled.map(plan=>{
  const candidates=matches.get(plan.id)
  const name=' '+words(plan.name)+' '
  const labels=[...categories].filter(category=>words(category).length>=3&&name.includes(' '+words(category)+' '))
  const specific=labels.filter(label=>!labels.some(other=>other!==label&&(' '+words(other)+' ').includes(' '+words(label)+' ')))
  const category=candidates?.size===1?[...candidates][0]:specific.length===1?specific[0]:plan.cat||plan.category||(plan.type==='income'?'Income':'Uncategorized')
  return {...plan,cat:resolveCategory(category,catalog)}
 })
 return {scheduled:plans,actuals}
}
