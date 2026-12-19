import {budgetActivity} from './budgetActivity.js'
import {displayPlan,planCategory} from './financeIdentity.js'
import {policyCategory} from './cashSourceIdentity.js'
import {resolveCategory,storedCategoryCatalog} from './categoryCatalog.js'
import {matchForecastActivity} from './dashboardMonthOutlook.js'
import {isTransferTransaction} from './reportingData.js'

const words=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()

export function prepareBudgetActuals(data){
 const catalog=data.categoryCatalog||storedCategoryCatalog()
 const actuals=budgetActivity(data.actuals).map(tx=>{
  const category=resolveCategory(tx.managementCategory||tx.category||tx.cat||'Uncategorized',catalog)
  return {...tx,reportCategory:category}
 })
 return actuals
}
export function accountingBudgetSources(data,through,actuals=prepareBudgetActuals(data)){
 const catalog=data.categoryCatalog||storedCategoryCatalog()
 const scheduled=(data.scheduled||[]).map(displayPlan)
 const historyStart=new Date(Date.parse(through+'T12:00:00Z')-69*86400000).toISOString().slice(0,10)
 const history=actuals.filter(tx=>tx.id&&!tx.pending&&!tx._deleted&&tx.date>=historyStart&&tx.date<=through&&!isTransferTransaction(tx)&&tx.reportCategory!=='Uncategorized')
 const bank=new Map(history.map(tx=>[tx.id,tx]))
 const from=new Date(Date.parse(through+'T12:00:00Z')-55*86400000).toISOString().slice(0,10)
 const {forecast,servicePlans}=matchForecastActivity({accounts:data.accounts||[],scheduled,actuals:actuals.filter(t=>t.date>=historyStart),today:through,from,end:through})
 const matches=new Map()
 for(const point of forecast.values())for(const occurrence of point.realization||[]){
  for(const status of occurrence.statuses){
   const tx=bank.get(status.actualId)
   if(status.status!=='posted'||!tx)continue
   if(!matches.has(occurrence.id))matches.set(occurrence.id,new Set())
   matches.get(occurrence.id).add(tx.reportCategory)
  }
 }
 const categories=new Set([...(data.accountingCategories||[]),...catalog.filter(c=>c.enabled!==false).map(c=>c.name),...history.map(tx=>tx.reportCategory)])
 const normalized=new Map()
 for(const category of categories){
  const key=words(category)
  if(key.length>=3&&!normalized.has(key))normalized.set(key,category)
 }
 const plans=scheduled.map(plan=>{
  const candidates=matches.get(plan.id)
  const name=' '+words(plan.name)+' '
  const exact=normalized.get(name.trim())
  const labels=[...normalized].filter(([key])=>name.includes(' '+key+' ')).map(([,label])=>label)
  const specific=labels.filter(label=>!labels.some(other=>other!==label&&(' '+words(other)+' ').includes(' '+words(label)+' ')))
  // Member income labels can contain spaces that the payroll description omits.
  const member=plan.type==='income'&&name.trim().match(/^([a-z]{2}) /)?.[1]
  const employer=value=>words(value).split(' ').slice(1).filter(w=>!['income','payroll','ap'].includes(w)).join('')
  const incomeLabels=member?[...normalized].filter(([key])=>key.startsWith(member+' ')&&key.endsWith(' income')&&employer(key).length>=4&&employer(name).includes(employer(key))):[]
  const income=incomeLabels.length===1?incomeLabels[0][1]:null
  const matched=candidates?.size===1?[...candidates][0]:null
  const assigned=resolveCategory(plan.cat||plan.category,catalog)
  const precise=exact||income||(specific.length===1? specific[0]:null)
  // A broad bank label such as Insurance must not erase an exact schedule name.
  const broader=matched&&precise&&(' '+words(precise)+' ').includes(' '+words(matched)+' ')
  const policy=plan.type==='expense'&&policyCategory(plan.name)
  const policyLabel=policy&&normalized.get(words(policy))
  const category=policyLabel||(broader?precise:matched)||exact||(planCategory(plan)===assigned&&assigned)||precise||assigned||(plan.type==='income'?'Income':'Uncategorized')
  return {...plan,cat:resolveCategory(category,catalog)}
 })
 // Annotate only unresolved debits in the comparison. Keep the source ledger unchanged.
 if(!servicePlans.size)return {scheduled:plans,actuals}
 const labels=new Map(plans.map(plan=>[plan.id,plan.cat]))
 return {scheduled:plans,actuals:actuals.map(tx=>{
  if(!servicePlans.has(tx.id)||!/^uncategorized$|^unclassified$|^unknown$/i.test(tx.reportCategory))return tx
  const label=labels.get(servicePlans.get(tx.id))
  return label?{...tx,reportCategory:label}:tx
 })}
}
