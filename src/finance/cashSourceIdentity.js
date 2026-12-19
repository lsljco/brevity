import {normalizeMerchantName} from './financialTruth.js'

// Household plan prefixes identify the contributor, not the destination account.
const contributors={NS:'Nyla',LJ:'Larry',LS:'Lorenzo',TS:'Terica',JS:'Javin'}
const ignored=new Set(['income','transfer','payroll','salary','deposit','payment','credit','debit','funds','direct','bank','checking','savings','account','pending','telephone','online','monthly','weekly','family','household','severance'])
const words=text=>normalizeMerchantName({name:String(text||'').replace(/(\d)([a-z])/ig,'$1 $2').replace(/['’]s\b/g,'')}).split(' ').filter(Boolean)
export const bankDescriptions=actual=>[actual.name,actual.merchant_name,actual.originalStatement,actual.original_description].filter(Boolean)
// The bank can append the memo directly to the masked destination number.
export function transferRoute(transaction) {
 const parts = bankDescriptions(transaction)
 for (const part of parts) {
  const match = String(part).match(/\bOLB\s+Transfer\s+from\s+\*+(\d{3,4})\s+to\s+\*+(\d{3,4})\s*(.*)$/i)
  if (match && match[1] !== match[2]) return {from:match[1], to:match[2], memo:match[3]}
 }
 return null
}

export function transfersCrossingCashScope(accounts, transactions) {
 const byBankId = new Map(accounts.filter(a=>a.plaidAccountId).map(a=>[a.plaidAccountId,a]))
 const routes = new Map()
 const legsByRoute = new Map()
 for (const transaction of transactions) {
  const route = transferRoute(transaction)
  const account = byBankId.get(transaction.accountId)
  const amount = Number(transaction.amount)
  if (!route || !account || !Number.isFinite(amount) || !amount) continue
  const debit = amount > 0
  const own = debit ? route.from : route.to
  const other = debit ? route.to : route.from
  if (account.mask && !String(account.mask).endsWith(own)) continue
  const key = route.from+'>'+route.to
  const legs = legsByRoute.get(key) || new Set()
  legs.add(debit ? 'debit' : 'credit')
  legsByRoute.set(key, legs)
  routes.set(transaction.id,{key,accountId:account.id,other})
 }
 return new Map([...routes].filter(([,route])=>
  legsByRoute.get(route.key).size === 1 &&
  !accounts.some(account=>account.id!==route.accountId && account.mask && String(account.mask).endsWith(route.other))
 ))
}

export function mortgageFundingMatches(plan, transaction) {
 if(plan.type!=='expense')return false
 const memo=transferRoute(transaction)?.memo.trim()||''
 if(/\bheloc\b/i.test(plan.name||''))return /^heloc(?: payment)?$/i.test(memo)
 return /\bmortgage\b/i.test(plan.name||'')&&/^mortgage(?: payment)?$/i.test(memo)
}

// Keep policy types distinct even when several premiums share one carrier.
export function policyCategory(title){
 const name=String(title||'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
 const match=name.match(/^(?:travelers? )?(homeowners?|home|umbrella|auto)(?: insurance(?: policy)?| policy)$/)
 return match ? (match[1].startsWith('home')?'Home':match[1]==='auto'?'Auto':'Umbrella')+' Insurance' : null
}
// Match creditor identity inside bank memo wrappers, never amount alone or a
// generic budget category. Keep this narrower than user-reviewed reconciliation.
export function expenseSourceMatches(plan,actual){
 if(plan.type!=='expense'||Number(actual.amount)<=0)return false
 // Banks often describe a HELOC payment as an OLB transfer without the lender.
 // Require the specific debt acronym and exact cents; never match by amount alone.
 if(/\bheloc\b/i.test(plan.name||'') && bankDescriptions(actual).some(text=>/heloc\b/i.test(text)&&!/\b(refund|reversal|fee)\b/i.test(text))
   && Math.round(Number(plan.amount)*100)===Math.round(Number(actual.amount)*100))return true
 const normalize=text=>words(String(text||'').replace(/\bcap\s+one\b/ig,'capital one'))
 const ignoredExpense=new Set([...ignored,'loan','bill','card','creditcard','ach','memo','entry','posted','today'])
 const tokens=normalize(String(plan.name||'').replace(/^[A-Z]{2}\s*(?:-\s*)?/,''))
  .filter(w=>w.length>=3&&!/\d/.test(w)&&!ignoredExpense.has(w))
 // Allowances describe a pool of purchases, not an individual creditor.
 if(!tokens.length||tokens.every(w=>['groceries','grocery','food','dining','fuel','gasoline','shopping','utilities','insurance','debt','other'].includes(w)))return false
 return bankDescriptions(actual).some(description=>{
  const bankWords=normalize(description)
  if(bankWords.some(w=>['transfer','refund','reversal'].includes(w)))return false
  return tokens.every(w=>bankWords.includes(w))
 })
}
// Only use an abbreviation as the employer when there is no longer source
// name. Keep ordinary bank codes and pay labels out of the identity.
const genericCodes=new Set(['ach','olb','pos','atm','eft','pmt','pay','net','tax','dep','usd','the','and','for','via','trf','xfr','wth'])
export function abbreviatedEmployer(plan){
 const tokens=words(plan.name).filter(w=>!ignored.has(w)&&!Object.values(contributors).some(n=>n.toLowerCase()===w))
 if(tokens.some(w=>w.length>=4&&!/\d/.test(w)))return null
 const codes=tokens.filter(w=>/^[a-z]{3}$/.test(w)&&!genericCodes.has(w))
 return codes.length===1?codes[0]:null
}
export function incomeSourceMatches(plan,actual,{allowContributor=true}={}){
 if(plan.type!=='income'||Number(actual.amount)>=0)return false
 const owner=plan.owner||contributors[String(plan.name||'').match(/^([A-Z]{2})\b/)?.[1]]
 const planWords=words(plan.name).filter(w=>w.length>=4&&!/\d/.test(w)&&!ignored.has(w)&&!Object.values(contributors).some(n=>n.toLowerCase()===w))
 const code=planWords.length?null:abbreviatedEmployer(plan)
 if(code){
  const initials=words(plan.name)[0]
  const contributor=Object.hasOwn(contributors,initials?.toUpperCase())?initials:null
  const descriptions=bankDescriptions(actual).map(words)
  if(!withinCashMatchTolerance(plan,actual)||descriptions.some(parts=>parts.some(w=>['refund','reversal','chargeback'].includes(w))))return false
  return descriptions.some(parts=>{
   if(!parts.includes(code))return false
   // Require the contributor and employer together in the same bank memo.
   if(contributor)return parts.some((word,i)=>word===contributor&&parts[i+1]===code)
   return parts.some(w=>w==='payroll'||w==='salary')
  })
 }
 return bankDescriptions(actual).some(description=>{
  const tokens=words(description), normalized=tokens.join(' ')
  if(/\b(refund|reversal)\b/.test(normalized))return false
  // A named payroll contribution can arrive as an internal bank transfer.
  // This links cash arrival only; it never reclassifies transfers as earned income.
  if(allowContributor&&owner&&/\b(payroll|salary)\b/.test(normalized)&&tokens.some(w=>w===String(owner).toLowerCase()||w===`${String(owner).toLowerCase()}s`))return true
  const phrases=new Set(tokens.flatMap((_,i)=>[tokens[i],tokens.slice(i,i+2).join(''),tokens.slice(i,i+3).join('')]))
  return planWords.length>0&&planWords.every(w=>phrases.has(w))
 })
}
export function withinCashMatchTolerance(plan,actual){
 const planned=Math.round(Math.abs(Number(plan.amount))*100),amount=Math.round(Math.abs(Number(actual.amount))*100)
 return planned>0&&Math.abs(amount-planned)<=Math.max(200,Math.min(2500,Math.round(planned*.02)))
}
