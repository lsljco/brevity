import {merchantContext,merchantSuggestion} from './merchantSuggestions.js'
import {applyTransactionRules,hasMatchingCategoryRule,transactionMatchesRule} from './transactionRules.js'
import {storedCategoryCatalog} from './categoryCatalog.js'
import {criteriaForSavedRule,describeRuleCriteria} from './ruleCriteria.js'
import {isTransferTransaction} from './reportingData.js'
import {vendorForExpense} from './vendorModel.js'
const norm=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const generic=new Set(['income','expense','payment','transfer','payroll','budget','monthly','weekly','bank','card','credit','debit','inc','llc','the'])
const meaningful=value=>norm(value).split(' ').filter(t=>t.length>2&&!generic.has(t))
const phrase=(text,value)=>{const n=norm(value);return meaningful(value).length>0&&(` ${norm(text)} `).includes(` ${n} `)}
const category=plan=>String(plan.cat||plan.category||'').trim()
const direction=tx=>Number(tx.amount)<0?'income':'expense'
const source=tx=>tx.originalStatement||tx.original_description||tx.name||''
const fingerprint=value=>JSON.stringify(value)

// Pair only unique posted bank transfers. Never copy a category across accounts.
function transferPairs(posted,accounts,overrides){
 const groups=new Map(),pairs=new Map()
 const accountKey=t=>t.accountId||t.acct
 const account=t=>accounts.find(a=>a.id===accountKey(t)||a.plaidAccountId===accountKey(t))
 for(const t of posted){
  const statement=source(t).trim().toLowerCase().replace(/\s+/g,' ')
  if(!t.date||!accountKey(t)||!isTransferTransaction(t)||!/^olb transfer from \*\d+ to \*\d+\b/.test(statement))continue
  const key=JSON.stringify([t.date,statement,Math.abs(Number(t.amount))])
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(t)
 }
 for(const rows of groups.values()){
  if(rows.length!==2)continue
  const [a,b]=rows
  if(direction(a)===direction(b)||(account(a)?.id||accountKey(a))===(account(b)?.id||accountKey(b)))continue
  if(rows.some(t=>t._deleted||overrides[t.id]?._deleted||overrides[t.id]?.category))continue
  pairs.set(a,b)
  pairs.set(b,a)
 }
 return pairs
}

// Only identity evidence can suggest a category. Equal amounts alone never do.
export function buildRuleSuggestions({planned=[],transactions=[],rules=[],accounts=[],overrides={},establishedCategories=[],directory={vendors:[],links:{}}}){
 const posted=transactions.filter(t=>!t.pending&&Number.isFinite(Number(t.amount))&&Number(t.amount)!==0)
 const vendors=(directory?.vendors||[]).filter(v=>!v.archived)
 const plans=planned.filter(p=>['income','expense'].includes(p.type)&&category(p)&&!p.deleted&&!p._deleted)
 const knownCategories=new Set([...plans.map(category),...establishedCategories].map(norm).filter(v=>v&&v!=='uncategorized'))
 const suggestions=new Map(),unresolved=[],counterparts=[]
 const pairs=transferPairs(posted,accounts,overrides)
 const applied=new Map()
 const effective=t=>{
  if(!applied.has(t))applied.set(t,applyTransactionRules(t,rules,accounts,catalog))
  return applied.get(t)
 }
 // Read the catalog once per report, not once per transaction/rule pair.
 const catalog=storedCategoryCatalog()
 const historicalRules=rules.map(rule=>({rule,matcher:{...rule,applyToExisting:true}}))
 const merchantKey=tx=>JSON.stringify([String(tx.merchant_name||tx.name||'').trim().toLowerCase(),direction(tx)])
 const protectedMerchants=new Map()
 const protect=(tx,rule)=>{
  if(!rule.actions?.updateCategory?.on||!rule.actions.updateCategory.value)return
  const key=merchantKey(tx)
  if(!protectedMerchants.has(key))protectedMerchants.set(key,new Set())
  protectedMerchants.get(key).add(rule)
 }
 // Protect explicit merchant scopes even if no in-scope charge was imported.
 for(const rule of rules){
  let criteria
  try{criteria=criteriaForSavedRule(rule)}catch{continue}
  const directions=criteria.filter(c=>c.field==='direction').map(c=>c.value)
  for(const c of criteria.filter(c=>c.field==='merchantName'&&c.operator==='exactly')){
   for(const amount of [1,-1]){
    const tx={merchant_name:c.value,amount}
    if(!directions.length||criteria.some(c=>c.join==='or')||directions.includes(direction(tx)))protect(tx,rule)
   }
  }
 }
 const context=merchantContext([...plans.map(category),...establishedCategories],vendors,transactions,overrides)
 for(const tx of transactions.filter(t=>Number.isFinite(Number(t.amount))&&Number(t.amount)!==0)){
  const insight=merchantSuggestion(tx,context)
  if(tx.pending&&!insight)continue
  if(overrides[tx.id]?._deleted||overrides[tx.id]?.category&&overrides[tx.id].category!=='Uncategorized')continue
  if(!tx.pending){
   const result=effective(tx)
   if(result._deleted||hasMatchingCategoryRule(result))continue
  }
  const postedTx=tx.pending?{...tx,pending:false}:tx
  const matching=historicalRules.filter(({matcher})=>transactionMatchesRule(postedTx,matcher,accounts,catalog))
  // Preserve explicit existing rule precedence. Never create a competing rule.
  if(matching.length){
   if(tx.pending)continue
   const {rule}=matching.at(-1)
   const hasPast=rule.applyToExisting||!rule.createdDate
   if(hasPast&&rule.actions?.updateCategory?.on&&rule.actions.updateCategory.value)continue
   let criteria;try{criteria=criteriaForSavedRule(rule)}catch{unresolved.push({transaction:tx,reason:'Existing rule needs manual review.'});continue}
   const value=rule.actions?.updateCategory?.value
   if(!value){unresolved.push({transaction:tx,reason:'Existing rule has no category assignment.'});continue}
   const plannedVendors=[...new Set(plans.filter(p=>category(p)===value&&p.type===direction(tx)).map(p=>p.vendorId).filter(id=>vendors.some(v=>v.id===id)))]
   const exactMerchant=insight&&criteria.some(c=>['merchantName','originalStatement'].includes(c.field)&&c.operator==='exactly'&&norm(c.value)===norm(insight.criteria[0].value))&&!criteria.some(c=>c.join==='or')
   const suggestedVendor=rule.actions?.assignVendor?.on?rule.actions.assignVendor.value:(exactMerchant&&insight.vendorId|| (plannedVendors.length===1?plannedVendors[0]:''))
   const id=`existing:${rule.id}`
   if(!suggestions.has(id))suggestions.set(id,{id,ruleId:rule.id,title:rule.name,criteria,category:value,vendorId:suggestedVendor,...(exactMerchant?{vendorName:insight.vendorName}:{}),accountId:rule.conditions?.accounts?.on?rule.conditions.accounts.value:'',createdDate:rule.createdDate,reason:'Reuse your existing category rule, complete its vendor assignment, and include matching past posted transactions.',transactions:[],evidence:fingerprint(rule)})
   suggestions.get(id).transactions.push(tx);continue
  }
  const other=pairs.get(tx)
  if(other&&hasMatchingCategoryRule(effective(other))&&!effective(other)._deleted){
   counterparts.push({transaction:tx,other,category:effective(other).category})
   continue
  }
  const assigned=vendorForExpense(directory,'posted',tx)
  let candidatePlans=plans.filter(p=>{
   if(p.type!==direction(tx))return false
   if(p.acct&&!accounts.some(a=>a.id===p.acct&&(a.id===(tx.accountId||tx.acct)||a.plaidAccountId===(tx.accountId||tx.acct))))return false
   const vendor=vendors.find(v=>v.id===p.vendorId)
   return p.vendorId&&assigned===p.vendorId || [p.name,...(vendor?[vendor.name,...(vendor.aliases||[])]:[])].some(label=>phrase(source(tx),label)||phrase(tx.merchant_name,label))
  })
  if(insight&&!candidatePlans.length){
    const id=fingerprint(['merchant',insight.criteria.map(c=>({...c,value:c.value.toLowerCase()})),insight.category])
    if(!suggestions.has(id))suggestions.set(id,{...insight,id,accountId:'',transactions:[],evidence:fingerprint(insight)})
    suggestions.get(id).transactions.push(tx);continue
  }
  if(tx.pending)continue
  const bankCategoryFallback=!candidatePlans.length&&knownCategories.has(norm(tx.category||tx.cat))
  if(bankCategoryFallback)candidatePlans=[{id:`category:${tx.category||tx.cat}`,name:tx.merchant_name||source(tx),cat:tx.category||tx.cat,type:direction(tx),vendorId:assigned}]
  const choices=new Map(candidatePlans.map(p=>[`${category(p)}|${p.vendorId||''}`,p]))
  if(choices.size!==1){unresolved.push({transaction:tx,reason:choices.size?'More than one projected category or vendor matches.':'No reliable identity match to a projected income or expense.'});continue}
  const plan=[...choices.values()][0]
  const vendorCandidates=vendors.filter(v=>v.id===plan.vendorId||v.id===assigned||[v.name,...(v.aliases||[])].some(label=>phrase(source(tx),label)||phrase(tx.merchant_name,label)))
  const vendor=vendors.find(v=>v.id===plan.vendorId)||(vendorCandidates.length===1?vendorCandidates[0]:null)
  // Exact observed identity plus direction and account is deliberately narrow.
  const field=tx.merchant_name?'merchantName':'originalStatement',value=tx.merchant_name||source(tx)
  if(!value||value.length>300){unresolved.push({transaction:tx,reason:'Statement text needs a shorter reviewed matching criterion.'});continue}
  const accountId=accounts.find(a=>a.id===(tx.accountId||tx.acct)||a.plaidAccountId===(tx.accountId||tx.acct))?.id
  if(!accountId){unresolved.push({transaction:tx,reason:'Link this bank account before suggesting a rule.'});continue}
  const criteria=[{field,operator:'exactly',value,join:'and'},{field:'direction',operator:'equals',value:direction(tx),join:'and'}]
  const id=fingerprint([criteria,accountId,category(plan),vendor?.id||''])
  if(!suggestions.has(id))suggestions.set(id,{id,criteria,category:category(plan),vendorId:vendor?.id||'',...(!isTransferTransaction(tx)&&vendorCandidates.length<2&&String(tx.merchant_name||'').trim()&&!/^(paypal|apple cash|transfer|ach|debit card|pending|payment)( |$)/.test(norm(tx.merchant_name))?{vendorName:insight?.vendorName||String(tx.merchant_name).trim()}:{}),accountId,title:`${plan.name} categorization`,reason:bankCategoryFallback?'The bank category matches a category in your chart of accounts.':`Matches projected ${plan.type}: ${plan.name}.`,transactions:[],evidence:fingerprint(plan)})
  suggestions.get(id).transactions.push(tx)
 }
 // A new merchant-wide rule could override an account, amount or statement
 // restriction. Keep the exceptions visible without offering bulk approval.
 for(const [id,row] of suggestions){
  if(row.ruleId||!row.criteria.some(c=>c.field==='merchantName'))continue
  const protectedRules=protectedMerchants.get(merchantKey(row.transactions[0]))
  if(!protectedRules)continue
  const details=[...protectedRules].map(rule=>{
   let scope
   try{scope=describeRuleCriteria(criteriaForSavedRule(rule),accounts)}catch{scope='Check saved criteria'}
   const account=rule.conditions?.accounts
   if(account?.on)scope+=' · '+(accounts.find(a=>String(a.id)===String(account.value))?.name||'Specific bank account')
   return (rule.name||rule.actions.updateCategory.value)+' ('+scope+')'
  }).join(', ')
  for(const transaction of row.transactions)unresolved.push({transaction,reason:'Outside the scope of a saved rule. To change coverage, edit the rule under Categorization rules. '+details})
  suggestions.delete(id)
 }
 return {counterparts,suggestions:[...suggestions.values()],unresolved:unresolved.map(row=>({...row,category:knownCategories.has(norm(row.transaction.category||row.transaction.cat))?(row.transaction.category||row.transaction.cat):'Uncategorized'})),postedCount:posted.length}
}
export function suggestionOperation(row,today){

 return {type:row.ruleId?'transaction.rule.update':'transaction.rule.create',...(row.ruleId?{targetId:row.ruleId}:{}),description:`${row.reason} Apply ${row.category} ${row.vendorId?'and the selected vendor ':''}to ${row.applyToExisting===false?'matching transactions from '+(row.createdDate||today):'all matching past and future posted transactions'}.`,payload:{title:row.title,criteria:row.criteria,category:row.category,vendorId:row.vendorId,accountId:row.accountId,applyToExisting:row.applyToExisting??true,createdDate:row.createdDate||today}}
}

export function suggestionOperations(rows,today,createId=()=>crypto.randomUUID()){
 const vendors=new Map(),rules=[]
 for(const row of rows){
   let vendorId=row.vendorId
   if(!vendorId&&row.vendorName?.trim()){
     const name=row.vendorName.trim(),key=name.toLowerCase()
     if(!vendors.has(key))vendors.set(key,{type:'vendor.create',targetId:createId(),description:'Create vendor '+name,payload:{name,accessMembers:[]}})
     vendorId=vendors.get(key).targetId
   }
   rules.push(suggestionOperation({...row,vendorId},today))
 }
 return [...vendors.values(),...rules]
}
