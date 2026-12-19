import test from 'node:test'
import assert from 'node:assert/strict'
import {reconcileLedgerRows,balancedTransfers} from './ledgerReconciliation.js'
import {markBudgetActivity,budgetActivity} from './budgetActivity.js'
import {meetingBudgetActual} from './meetingBudgetActual.js'
import {identifyBankCategory} from './financeIdentity.js'
import {dashboardMonthOutlook} from './dashboardMonthOutlook.js'
import {isTransferTransaction} from './reportingData.js'
import {prepareDirectProposal} from '../../netlify/functions/brevity-assistant-actions.mjs'
import {defaultActionPermissions} from '../../netlify/lib/assistant-action-contract.mjs'
import {transactionSection} from './financeExportData.js'
const accounts=['Operating Account','Grocery Account'].map((name,i)=>({name,id:'a'+i,mask:'100'+i,plaidAccountId:'b'+i,type:'checking',plaidType:'depository',plaidSubtype:'checking',balance:1000,activityOnly:!!i}))
const today='2026-06-15',month='2026-06'
const scheduled=[{type:'expense',id:'g',acct:'a0',name:'Groceries',cat:'Groceries',amount:100,start:'2026-06-24',freq:'once'}]
const send={id:'out',date:today,amount:70,accountId:'b0',name:'OLB Transfer from *000 to *001 Groceries',category:'Transfer'}
const receive={...send,accountId:'b1',id:'in',amount:-70}
const direct={...send,id:'direct',category:'Groceries',name:'Kroger',amount:10}
const purchase={...direct,accountId:'b1',id:'purchase',amount:48}
const actuals=markBudgetActivity([send,receive,direct,purchase],accounts)
const data={accounts,scheduled,actuals,rows:actuals,today,month}
test('funding and direct purchases consume once, recipient spending stays in bank reporting',()=>{
 const m=meetingBudgetActual(data,month,today)
 assert.equal(m.rows.find(r=>r.category==='Groceries').posted,80)
 const one=dashboardMonthOutlook({...data,accounts:[accounts[0]]})
 assert.equal(one.remaining.expense,20)
 assert.equal(one.actual.expense,80)
 assert.equal(dashboardMonthOutlook({...data,accounts:[accounts[0]],ledger:actuals}).actual.expense,58)
 assert.equal(isTransferTransaction(actuals[0]),true)
 const audit=reconcileLedgerRows(data)
 assert.deepEqual([...audit.budgeted].sort(),['direct','out'])
 assert.equal(audit.details.get('purchase').paired,false)
 assert.match(audit.details.get('purchase').label,/counted at funding/)
 assert.match(audit.details.get('out').label,/80.00 posted/)
 assert.equal(transactionSection(actuals,accounts,{audit}).rows[0][5],'transfer')
})
test('equal transfers need equal counts, same date, direction, status and unique masks',()=>{
 const txs=[send,receive,{...send,id:'second'},{...receive,id:'secondIn'}]
 assert.equal(balancedTransfers(accounts,txs).size,4)
 for(const changed of [{date:'2026-06-14'},{amount:-69},{pending:true},{accountId:'b0'}])assert.equal(balancedTransfers(accounts,[send,{...receive,...changed}]).size,0)
 assert.equal(balancedTransfers(accounts,txs.slice(0,3)).size,0)
 assert.equal(markBudgetActivity([send],[...accounts,{mask:'2001'}])[0].groceryFunding,undefined)
 assert.equal(markBudgetActivity([{...send,name:'OLB Transfer from *002 to *001'}],accounts)[0].groceryFunding,undefined)
})
test('reviewed prior obligation keeps cash date, consumes only earlier budget and leaves later forecast open',()=>{
 const check={...direct,id:'check',name:'Check # 123',category:'HELOC Payment',tags:['Budget month 2026-05'],_reviewedBudgetMonth:true}
 const [row]=markBudgetActivity([check],accounts)
 const [budget]=budgetActivity([row])
 assert.equal(row.date,today);assert.equal(budget.date,'2026-05-31')
 assert.equal(budgetActivity([budget])[0].bankPostingDate,today)
 const model={...data,actuals:[row],scheduled:[{...scheduled[0],name:'HELOC Payment',cat:'HELOC Payment'}]}
 assert.equal(meetingBudgetActual(model,month,today).transactions.length,0)
 assert.equal(meetingBudgetActual(model,'2026-05',today).transactions.length,1)
 assert.equal(dashboardMonthOutlook(model).remaining.expense,100)
 assert.equal(dashboardMonthOutlook(model).actual.expense,10)
})
test('specific merchants override generic bank codes while reviewed choices stay in place',()=>{
 for(const [name,category] of [['Xfinity','Internet'],['GenSpark','Apps'],['Tidal Wave Auto Spa','Auto Care'],['Five Below','Shopping']]){
  const row={...direct,name,category:'GENERAL_SERVICES'}
  assert.equal(identifyBankCategory(row).category,category)
  assert.equal(identifyBankCategory({...row,_categorySource:'reviewed'}).category,row.category)
 }
})
test('category assignment does not clear a different future bill or reuse a pending hold',()=>{
 const internet={...direct,name:'Xfinity',category:'Internet',pendingTransactionId:'hold'}
 const bank=[internet,{...internet,id:'hold',pending:true}]
 const result=reconcileLedgerRows({...data,rows:bank,actuals:bank,scheduled:[{...scheduled[0],name:'Cable / Internet / Landline',cat:'Utilities'}]})
 assert.deepEqual([...result.budgeted],['direct'])
 assert.match(result.details.get('direct').label,/Category only/)
 assert.equal(result.details.get('direct').match,undefined)
})
test('direct bulk category review requires valid source snapshot and eligible records',async()=>{
 const review=(transaction,version=1)=>prepareDirectProposal({input:{summary:'Category review',expectedVersion:2,operation:{type:'transaction.bulk.update',description:'Update category',payload:{transactionIds:[transaction.id],sourceVersion:version,category:'Apps'}}},session:{member:'Larry',role:'admin'},permissions:defaultActionPermissions('admin'),repository:{saveProposal:async()=>{}},resources:{read:async key=>key==='shared:plaid_actuals_cache'?{value:[transaction],version:1}:{value:{},version:2}},id:'test-proposal'})
 assert.equal((await review(direct)).operations[0].payload.category,'Apps')
 await assert.rejects(review(send),/non-transfer/)
 await assert.rejects(review({...direct,pending:true}),/posted/)
 await assert.rejects(review(direct,2),/changed/)
})
test('paired lender funding is distinct from an actual mortgage or HELOC payment',()=>{
 for(const name of ['Mortgage','HELOC']){
  const accounts2=[accounts[0],{...accounts[1],activityOnly:false,name:'Projects'}]
  const pair=[send,receive].map(t=>({...t,pending:true,name:'OLB Transfer from *000 to *001'+name}))
  const result=reconcileLedgerRows({...data,accounts:accounts2,rows:pair,actuals:pair,scheduled:[{...scheduled[0],name,cat:'Housing',amount:70,start:today}]})
  assert.equal(result.details.get('out').funding,true)
  assert.match(result.details.get('out').label,/verify lender payment/)
  assert.equal(result.details.get('in').funding,false)
  assert.equal(result.budgeted.size,1)
 }
})
test('accepted categories take precedence over stale conflicting rules',()=>{
 const row={...direct,_ruleCategoryConflict:true,_acceptedCategory:'Groceries'}
 const audit=reconcileLedgerRows({...data,rows:[row],actuals:[row]})
 assert.equal(audit.details.get(row.id).review,false)
 assert.ok(audit.budgeted.has(row.id))
})
