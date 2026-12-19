// Reporting metadata only. Keep the bank description and account link intact.
const memo = t => [t.name,t.merchant_name,t.originalStatement,t.original_description].filter(Boolean).join(' ')
const owner = {LS:'lorenzo',TS:'terica',LJ:'larry',JS:'javin',NS:'nyla'}
const cardPlan = /^([A-Z]{2})\s*(?:-\s*)?capital one(?: cc)?(?: payment)?$/i
const fitness = /^life\s*time fitness\b/i
const crh = /^JS\s*-?\s*(?:CRH|old\s*castle)\b/i
export function planCategory(p){
 const name=String(p.name||'').trim()
 if(p.type==='income' && crh.test(name))return 'JS - Old Castle Income'
 if(p.type!=='expense')return null
 if(/^cable\s*\/\s*internet\s*\/\s*landline$/i.test(name))return 'Internet'
 if(cardPlan.test(name))return 'Credit Cards'
 if(fitness.test(name))return 'Gym Membership'
 if(/^groceries(?: allowance| budget)?$/i.test(name))return 'Groceries'
 if(/^(gas(?:oline)?\s*\/\s*fuel|fuel)( allowance| budget)?$/i.test(name))return 'Gas/Fuel'
 if(/^peacock(?: \(\d+\))?$/i.test(name))return 'Subscriptions'
 return null
}
export function displayPlan(p){
 const cat=planCategory(p)
 return cat && (!p.cat||/^(income|utilities|housing|healtho|health|food|transportation|uncategorized)$/i.test(p.cat))?{...p,cat}:p
}
export function identifyBankCategory(t,plans=[]){
 const text=memo(t)
 if(t.managementCategory||t._acceptedCategory||t._categorySource==='reviewed'||t.splits?.length)return t
 const old=String(t.category||t.cat||'')
 const merchant=String(t.name||t.merchant_name||'').trim()
 const raw=!t._ruleAppliedCategory&&!t._ruleCategoryConflict&&!t._categoryResolved
 if(raw&&/\bOLB Transfer from \*+\d{3,4} to \*+\d{3,4}/i.test(text)&&!(Number(t.amount)<0&&/\b(?:JS|LJ|LS|TS|NS)\b.*(?:income|crh|genesco|old castle)/i.test(text))){
  return {...t,category:'Transfer',_categoryResolved:true,_categorySource:'bank-route',categoryReason:'Bank transfer between masked accounts.'}
 }
 if(raw&&Number(t.amount)>0&&!/\b(?:transfer|refund|reversal)\b/i.test(text)){
  const exact={'xfinity':'Internet','tidal wave auto spa':'Auto Care','genspark':'Apps','five below':'Shopping','kroger fuel':'Gas/Fuel','instacart':'Groceries'}
  const specific=Object.hasOwn(exact,merchant.toLowerCase())?exact[merchant.toLowerCase()]:null
  if(specific)return {...t,category:specific,_categoryResolved:true,_categorySource:'merchant',categoryReason:'Specific merchant description.'}
 }
 let category
 if(Number(t.amount)<0){
  if(/\bJS\s*-?\s*(CRH|Old\s*Castle)\s+Income\b/i.test(text)&&/\btransfer\b/i.test(text))category='JS - Old Castle Income'
  else if(/\bpayroll\b/i.test(text)&&/\bjavin\b/i.test(text)&&/(?:\bcrh|\bold\s*castle|service1)\b/i.test(text)&&plans.some(p=>p.type==='income'&&crh.test(p.name)))category='JS - Old Castle Income'
 }else if(Number(t.amount)>0){
  if(/\bkroger fuel\b/i.test(text))category='Gas/Fuel'
  else if(/\b(apple cash balan(?:ce)?|paypal purchase)\b/i.test(text))category='Uncategorized'
  else if(/\btidal wave auto spa\b/i.test(text))category='Auto Care'
  else if(/\bxfinity\b/i.test(text))category='Internet'
  else if(/\bfirebirds wood fired grill\b/i.test(text))category='Food & Dining'
  else if(/\b(peacock|genspark)\b/i.test(text))category='Subscriptions'
  else if(/^(kroger|publix|the fresh market)$/i.test(t.name||''))category='Groceries'
  else if(/\blife\s*cafe at life time\b/i.test(text)&&plans.some(p=>fitness.test(p.name)&&p.type==='expense'&&p.acct&&p.acct===t.localAccountId&&Math.round(p.amount*100)===Math.round(t.amount*100)))category='Gym Membership'
 }
 if(!category)return t
 const generic=/^(|uncategorized|unknown|other|income|transfer[_ ](?:in|out)|food|food & dining|entertainment|subscriptions|general_merchandise|shopping|transportation|food_and_drink)$/i.test(old)
 if(!generic&&old!==category)return t
 if(t._ruleAppliedCategory&&old!==category&&!(/^(food|food & dining|subscriptions|entertainment)$/i.test(old)&&/kroger fuel|apple cash balan|life\s*cafe at life time|peacock/i.test(text)))return t
 return {...t,category,_categoryResolved:true,_categorySource:'merchant',categoryReason:category==='Uncategorized'?'Payment purpose needs receipt review.':'Specific merchant or payroll description.'}
}

// Narrow evidence for variable bills. Never close a different cardholder's payment.
export function variableBill(p,t,days){
 if(p.type!=='expense'||t.pending||Number(t.amount)<=0||!(p.amount>0)||days>2)return false
 const text=memo(t),name=String(p.name||'').trim()
 if(/\b(fee|refund|reversal|transfer|return|reversed|chargeback|partial)\b/i.test(text))return false
 if(days===0&&Math.round(t.amount*100)===Math.round(p.amount*100)){
  const title=name.replace(/^[A-Z]{2}\s*-\s*/,'')
  if(/^(protective|pacific) life insurance$/i.test(title)&&/life insurance/i.test(t.category||'')&&title.toLowerCase()===String(t.name).toLowerCase()+' insurance')return true
  if(/^sawnee emc - electric$/i.test(title)&&/^sawnee emc$/i.test(t.name)&&/^electric$/i.test(t.category))return true
  if(/^care credit \(synchrony\)$/i.test(title)&&/^synchrony$/i.test(t.name)&&/care credit/i.test(t.category))return true
 }
 const card=name.match(cardPlan)
 if(card){
  const who=owner[card[1].toUpperCase()]
  return !!who&&days===0&&/\bcapital one\s+(crcardpmt|card payment|payment)\b/i.test(text)&&
   text.toLowerCase().split(/\W+/).includes(who)&&t.amount>=p.amount*.8&&t.amount<=p.amount*2
 }
 if(/^constellation natural gas$/i.test(name))return /\bconstellation\b/i.test(text)&&/natural gas/i.test(t.category||text)&&Math.abs(t.amount-p.amount)<=p.amount*.4
 if(/^traveler'?s umbrella (policy|insurance)$/i.test(name))return /\btravelers\b/i.test(text)&&/^umbrella insurance$/i.test(t.category)&&Math.abs(t.amount-p.amount)<=2
 if(fitness.test(name))return days===0&&/\blife\s*cafe at life time\b/i.test(text)&&Math.round(t.amount*100)===Math.round(p.amount*100)
 if(/^peacock(?: \(\d+\))?$/i.test(name))return days<=1&&/\bpeacock\b/i.test(text)&&Math.abs(t.amount-p.amount)<=15
 return false
}
export function cardIdentityConflict(p,t){
 const m=String(p.name||'').trim().match(cardPlan)
 if(!m)return false
 const tokens=memo(t).toLowerCase().split(/\W+/)
 return Object.values(owner).some(person=>tokens.includes(person)&&person!==owner[m[1].toUpperCase()])
}
