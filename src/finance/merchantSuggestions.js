import {isTransferTransaction} from './reportingData.js'

const normalize=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const identities=[
 {name:'CNN',pattern:/^cnn(?: digital| subscription)?$/,categories:['Subscriptions','Subscription'],reason:'CNN digital charges match your Subscriptions category.'},
 {name:'Five Guys',pattern:/^five guys(?: burgers(?: and fries)?| burgers fries)?(?: [0-9]+)?$/,categories:['Food & Dining','Dining Out','Restaurants','Food & Drink']},
 {name:'Protective Life',pattern:/^protective life(?: insurance(?: co| company)?| ins(?: co)?| premium)?$/,categories:['Life Insurance','Life Insurance Premiums']}
]
const categorySignals=[
 [/life insurance/,['Life Insurance','Life Insurance Premiums']],
 [/grocer|supermarket/,['Groceries','Grocery']],
 [/restaurant|fast food|food and drink|food drink|dining/,['Food & Dining','Restaurants','Dining Out','Food & Drink']],
 [/internet|cable/,['Internet','Utilities']],
 [/electricity|electric utility/,['Electric','Utilities']],
 [/gas station|gasoline|fuel station/,['Gas/Fuel','Fuel','Gas']],
 [/pharmac|drugstore/,['Pharmacy','Medical / Pharmaceutical']]
]
const merchant=row=>String(row.merchant_name||row.name||'').trim()
export function merchantSuggestion(tx,{categories,vendors,history}){
 if(Number(tx.amount)<=0||isTransferTransaction(tx))return null
 const observed=merchant(tx),key=normalize(observed)
 if(!key||observed.length>120||/^(?:paypal|apple cash|transfer|ach|debit card|pending|payment)(?: |$)/.test(key))return null
 const statement=normalize(tx.originalStatement||tx.original_description||tx.name)
 const appleBilling=/^(apple|apple com bill)$/.test(key)&&(' '+statement+' ').includes(' apple com bill ')
 const profile=appleBilling?{name:'Apple',categories:['Subscriptions','Subscription'],reason:'The statement contains APPLE.COM/BILL, a digital billing descriptor. Subscriptions is suggested for review.'}:identities.find(entry=>entry.pattern.test(key))
 const bankHint=normalize([tx.bankCategoryDetail,tx.personal_finance_category?.detailed,tx.personal_finance_category?.primary,tx.category,tx.cat].filter(Boolean).join(' '))
 const prior=history.get(appleBilling?key+'|apple.com/bill':key)
 if(prior?.size>1&&!appleBilling)return null
 const learned=prior?.size===1?[...prior][0]:null
 const options=appleBilling?profile.categories:learned?[learned]:profile?.categories||categorySignals.find(([pattern])=>pattern.test(bankHint))?.[1]
 const category=options?.map(option=>categories.get(normalize(option))).find(Boolean)
 if(!category)return null
 const name=profile?.name||observed
 const matches=vendors.filter(v=>[v.name,...(v.aliases||[])].some(alias=>[key,normalize(name)].includes(normalize(alias))))
 if(matches.length>1)return null
 return {category,vendorId:matches[0]?.id||'',vendorName:name,title:name,reason:appleBilling?profile.reason:learned?'Matches your previously reviewed category for this merchant.':profile?(profile.reason||'Recognized merchant and matching household category.'):'The bank merchant classification matches a household category.',
 criteria:[{field:'merchantName',operator:'exactly',value:observed,join:'and'},...(appleBilling?[{field:'originalStatement',operator:'words',value:'Apple com bill',join:'and'}]:[]),{field:'direction',operator:'equals',value:'expense',join:'and'}]}
}
export function merchantContext(categories,vendors,transactions,overrides){
 const history=new Map()
 for(const tx of transactions){
   const reviewed=overrides[tx.id]
   if(!reviewed?.category||reviewed._deleted||tx.pending||Number(tx.amount)<=0||isTransferTransaction(tx)||normalize(reviewed.category)==='uncategorized')continue
   const merchantKey=normalize(merchant(tx))
   const descriptor=normalize(tx.originalStatement||tx.original_description||tx.name)
   const key=/^(apple|apple com bill)$/.test(merchantKey)&&(' '+descriptor+' ').includes(' apple com bill ')?merchantKey+'|apple.com/bill':merchantKey
   if(!history.has(key))history.set(key,new Set())
   history.get(key).add(reviewed.category)
 }
 return {categories:new Map(categories.map(name=>[normalize(name),name])),vendors,history}
}
