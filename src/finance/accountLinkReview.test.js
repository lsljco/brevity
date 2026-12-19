import test from 'node:test'
import assert from 'node:assert/strict'
import {accountLinkGroups,accountReviewQueue,reviewedTransactionMetadata} from './accountLinkReview.js'
import {applyTransactionRules} from './transactionRules.js'
const account={id:'operating',name:'Operating',institution:'Example Bank',mask:'1234',type:'checking'}
const source={accountId:'bank',institution:'Example Bank',mask:'1234',type:'depository',subtype:'checking',name:'Checking'}
const rows=[{id:'1',accountId:'bank'},{id:'2',accountId:'bank',pending:true}]
test('account review groups source IDs and suggests only unique matching identity without writes',()=>{
 const before=JSON.stringify({account,source,rows});const [group]=accountLinkGroups([account],rows,[source]);assert.equal(group.count,2);assert.equal(group.pending,1);assert.equal(group.suggestion.id,'operating');assert.equal(JSON.stringify({account,source,rows}),before)
})
test('missing, conflicting, already linked and incompatible identities never suggest a replacement',()=>{
 for(const [accounts,sources] of [[[account],[]],[[account, {...account,id:'duplicate'}],[source]],[[{...account,plaidAccountId:'old'}],[source]],[[account],[{...source,mask:'5678'}]],[[account],[{...source,subtype:'savings'}]],[[account],[source,source]]])assert.equal(accountLinkGroups(accounts,rows,sources)[0].suggestion,null)
 const linked={...account,plaidAccountId:'bank',plaidType:'depository',plaidSubtype:'checking'};assert.equal(accountLinkGroups([linked],rows,[source]).length,0)
 assert.equal(accountLinkGroups([account],[{id:'missing'}],[source])[0].suggestion,null)
})

test('category review clears only explicitly resolved rows and never deletes bank history or links accounts',()=>{
 const original=[{id:'one',accountId:'unlinked',category:'TRANSPORTATION',pending:false},{id:'two',accountId:'unlinked',category:'TRANSPORTATION',pending:false},{id:'pending',accountId:'unlinked',pending:true}]
 const rows=original.map(row=>reviewedTransactionMetadata(row,row.id==='one'?{category:'Fuel'}:{}))
 assert.equal(accountReviewQueue([],rows,[])[0].count,2)
 assert.equal(accountReviewQueue([],rows,[],{includeResolved:true})[0].count,3)
 assert.equal(original[0].category,'TRANSPORTATION')
 assert.equal(accountReviewQueue([],original.map(r=>reviewedTransactionMetadata(r,{category:'Uncategorized'})),[])[0].count,3)
})

test('a reviewed rule clears all past matches and future posted arrivals; pending and other merchants remain',()=>{
 const rule={id:'fuel',applyToExisting:true,criteria:[{field:'merchantName',operator:'exactly',value:'Fuel Store',join:'and'}],actions:{updateCategory:{on:true,value:'Fuel'}}}
 const bank=[{id:'old',name:'Fuel Store',merchant_name:'Fuel Store',date:'2026-01-01',accountId:'unlinked',pending:false},{id:'new',name:'Fuel Store',merchant_name:'Fuel Store',date:'2026-11-21',accountId:'unlinked',pending:false},{id:'pending',merchant_name:'Fuel Store',pending:true,accountId:'unlinked'},{id:'other',merchant_name:'Other store',pending:false,accountId:'unlinked'}]
 const rows=bank.map(r=>reviewedTransactionMetadata(applyTransactionRules(r,[rule])))
 assert.deepEqual(accountReviewQueue([],rows,[])[0].transactions.map(r=>r.id),['other','pending'])
 assert.equal(accountReviewQueue([],rows,[],{includeResolved:true})[0].count,4)
 assert.equal(accountReviewQueue([],rows.filter(r=>r.id==='old'||r.id==='new'),[]).length,0)
})

test('Transactions keeps every loaded source visible including linked, categorized and empty accounts',()=>{
 const operating={...account,name:'Operating Account',mask:'2200',plaidAccountId:'operating-bank',plaidType:'depository',plaidSubtype:'checking'}
 const sources=Array.from({length:13},(_,i)=>({...source,accountId:i===0?'operating-bank':'bank-'+i,name:i===1?'LSLJ Savings':'Checking '+i,mask:i===0?'2200':String(8000+i)}))
 const actuals=[{accountId:'operating-bank',id:'posted',_reviewComplete:true},...sources.slice(2,11).map(s=>({accountId:s.accountId,id:s.accountId}))]
 const groups=accountReviewQueue([operating],actuals,sources,{allAccounts:true})
 assert.equal(groups.length,13)
 const op=groups.find(g=>g.account?.name==='Operating Account')
 assert.equal(op.count,0);assert.equal(op.totalCount,1);assert.equal(op.source.mask,'2200')
 assert.equal(groups.find(g=>g.source.name==='LSLJ Savings').totalCount,0)
 assert.deepEqual(accountReviewQueue([operating],actuals,sources,{allAccounts:true,includeResolved:true}).find(g=>g.sourceId==='operating-bank').transactions.map(t=>t.id),['posted'])
 assert.equal(accountReviewQueue([operating],actuals,sources).length,9)
})

import {bankActivityAccounts,bankActivityScope} from './accountLinkReview.js'
import {scopePlaidTransactionsByAccount} from './financeRefresh.js'
import {cashForecastScope} from './calendarSemantics.js'
const home={...account,plaidAccountId:'linked',plaidType:'depository',plaidSubtype:'checking'}
const other={...source,mask:'4321',balance:999,currentBalance:999,availableBalance:999}
test('outside accounts retain exact bank identity without adding to forecast cash',()=>{
 const additional=bankActivityAccounts([home],[other,{...source,accountId:'linked'}])
 assert.equal(additional.length,1)
 assert.equal(additional[0].plaidAccountId,'bank')
 assert.equal(Object.keys(additional[0]).some(k=>/balance/i.test(k)),false)
 assert.deepEqual(cashForecastScope([home,...additional],[]).accounts,[home])
 assert.equal(accountLinkGroups([home,...additional],rows,[other]).length,0)
})
test('ledger scopes preserve linked, pending and genuinely unknown records independently',()=>{
 const extra=bankActivityAccounts([home],[other])
 const input=[...rows,{id:'x',accountId:'linked'},{id:'y',accountId:'unknown'}]
 function scope(selection,id){
  const s=bankActivityScope([home,{id:'reserve'}],extra,selection,id)
  return scopePlaidTransactionsByAccount(input,s.links,s.ids,s)
 }
 assert.deepEqual(scope(null).included,input)
 assert.deepEqual(scope(null).unmapped,[input[3]])
 assert.deepEqual(scope(new Set(['operating'])).included,[input[2]])
 assert.deepEqual(scope(null,extra[0].id).included,rows)
 assert.deepEqual(scope(null,'absent').included,[])
})
test('duplicate or missing evidence and potential reconnections stay unresolved',()=>{
 for(const list of [[other,other],[{...other,mask:null}],[source],[{...other,accountId:'linked'}],[{...other,accountId:''}],[{...other,type:'other'}]])assert.deepEqual(bankActivityAccounts([home],list),[])
})
