import test from 'node:test'
import assert from 'node:assert/strict'
import {manualReconciliationRow,manualReconciliationOperation} from './manualReconciliation.js'
import {buildOutstandingCashForecast} from './outstandingCashForecast.js'
import {reconcileFinanceDay} from './reconciliation.js'
import {txOccursOnDate} from './projection.js'
import {defaultActionPermissions} from '../../netlify/lib/assistant-action-contract.mjs'
import {prepareDirectProposal} from '../../netlify/functions/brevity-assistant-actions.mjs'
import {executeRecordOperations} from '../../netlify/lib/assistant-action-executor.mjs'

const today='2026-11-26',now=()=>new Date('2026-11-26T17:00:00Z')
const account={id:'cash',name:'Operating',type:'checking',balance:10000,plaidCurrentBalance:10000,plaidAccountId:'bank',plaidType:'depository',plaidSubtype:'checking'}
const plan={id:'heloc',name:'Tower Heloc Payment',amount:2876.22,type:'expense',acct:'cash',freq:'once',start:today}
const actual={id:'pending-heloc',name:'Pending: 11/26/2026 - Telephone / OLB Transfer Debit OLB Transfer from *200 to *607HELOC',amount:2876.22,accountId:'bank',date:today,pending:true,category:'TRANSFER_OUT'}
const input={scheduled:[plan],actuals:[actual],accounts:[account],planId:plan.id,actualId:actual.id,occurrenceDate:today}
const session={member:'Larry',role:'admin'},permissions=defaultActionPermissions('admin')
const forecast=(plans=[plan],bank=[actual],acct=account)=>buildOutstandingCashForecast([acct],plans,bank,{today,days:10,pastDays:10})

test('HELOC transfer debit automatically consumes the projection once for current and available anchors',()=>{
 const current=forecast().get(today)
 assert.equal(current.bal,7123.78);assert.equal(current.remainingDelta,0);assert.equal(current.pendingDelta,-2876.22)
 assert.equal(current.realization[0].statuses[0].status,'pending')
 assert.equal(forecast([plan],[actual],{...account,plaidAvailableBalance:7123.78}).get(today).bal,7123.78)
 const posted={...actual,id:'posted',pending:false,pendingTransactionId:actual.id,date:'2026-11-27'}
 const saved=buildOutstandingCashForecast([{...account,plaidCurrentBalance:7123.78}],[plan],[actual,posted],{today:'2026-11-27',days:10,pastDays:10})
 assert.equal(saved.get('2026-11-27').bal,7123.78)
 assert.equal(saved.get(today).realization[0].statuses[0].status,'posted')
 const day=reconcileFinanceDay({scheduled:[plan],actuals:[actual],date:today,matchWindowDays:0,accountMap:{bank:'cash'},exactAmounts:true})
 assert.equal(day.rows[0].state,'pending-match')
})
test('HELOC inference requires identity, exact cents, direction, correct account and a unique pair',()=>{
 for(const change of [{name:'OLB Transfer unrelated'},{amount:2876.23},{amount:-2876.22},{accountId:'other'}])assert.equal(forecast([plan],[{...actual,...change}]).get(today).remainingDelta,-2876.22)
 assert.equal(forecast([plan,{...plan,id:'another'}]).get(today).remainingDelta,-5752.44)
 assert.equal(forecast([plan],[actual,{...actual,id:'another'}]).get(today).remainingDelta,-2876.22)
})
test('manual matches support different descriptions, pending transfers and credits without altering bank data',()=>{
 const bank={...actual,name:'Unknown bank memo'}
 const row=manualReconciliationRow({...input,actuals:[bank]})
 const linked={...plan,reconciliation:row.evidence}
 assert.equal(forecast([linked],[bank]).get(today).remainingDelta,0)
 const income={...plan,type:'income',name:'Expected income'},credit={...bank,amount:-2876.22}
 const creditRow=manualReconciliationRow({...input,scheduled:[income],actuals:[credit]})
 assert.equal(forecast([{...income,reconciliation:creditRow.evidence}],[credit]).get(today).bal,12876.22)
 assert.equal(bank.name,'Unknown bank memo')
})
test('manual pending links follow explicit posted identity across date and name changes, never changed amounts or vanished rows',()=>{
 const bank={...actual,name:'Unknown bank memo'},row=manualReconciliationRow({...input,actuals:[bank]})
 const linked={...plan,reconciliation:row.evidence}
 const posted={...bank,id:'posted',pending:false,pendingTransactionId:bank.id,name:'Final bank memo',date:'2026-11-27'}
 const run=rows=>buildOutstandingCashForecast([{...account,plaidCurrentBalance:7123.78}],[linked],rows,{today:'2026-11-27',days:10,pastDays:10}).get(today).realization[0].statuses[0].status
 assert.equal(run([bank,posted]),'posted');assert.equal(run([{...posted,amount:2876.23}]),'expected');assert.equal(run([]),'expected')
 assert.equal(run([{...posted,id:bank.id,pendingTransactionId:null}]),'posted')
 assert.equal(run([{...posted,pendingTransactionId:null}]),'expected')
})
test('manual matching rejects cross-account, opposite direction, partial payments, reused records and superseded pending rows',()=>{
 for(const change of [{accountId:'other'},{amount:-2876.22},{amount:2000}])assert.throws(()=>manualReconciliationRow({...input,actuals:[{...actual,...change}]}))
 assert.throws(()=>manualReconciliationRow({...input,occurrenceDate:'2026-11-25'}))
 const row=manualReconciliationRow(input),linked={...plan,id:'previous',reconciliation:row.evidence}
 assert.throws(()=>manualReconciliationRow({...input,scheduled:[plan,linked]}),/already linked/)
 assert.throws(()=>manualReconciliationRow({...input,actuals:[actual,{...actual,id:'posted',pending:false,pendingTransactionId:actual.id}]}),/has posted/)
})
test('reviewed manual matching saves one recurring occurrence with Undo evidence; stale bank snapshots cannot execute',async()=>{
 const recurring={...plan,freq:'monthly',start:'2026-10-28'},bank={...actual,name:'Unknown bank memo'}
 const selected=manualReconciliationRow({...input,scheduled:[recurring],actuals:[bank],occurrenceDate:'2026-11-28'})
 for(const stale of [false,true]){
  let finance={transactions:[recurring],accounts:[account]},bankRows=[bank],writes=0
  const resources={async read(key){return{version:3,value:structuredClone(key==='shared:plaid_actuals_cache'?bankRows:finance)}},async write(key,value){writes++;finance=value;return{version:4,value}}}
  const proposal=await prepareDirectProposal({input:{summary:'Manually match bank debit',expectedVersion:3,operations:[manualReconciliationOperation(selected)]},session,permissions,repository:{saveProposal:async()=>{}},resources,now:now(),id:`manual-${stale}`})
  assert.equal(writes,0)
  if(stale){bankRows=[{...bank,pending:false}];await assert.rejects(executeRecordOperations({proposal,session,permissions,resources,now}));assert.equal(writes,0);continue}
  const result=await executeRecordOperations({proposal,session,permissions,resources,now})
  const saved=finance.transactions.find(row=>row.reconciliation)
  assert.equal(saved.start,today);assert.equal(saved.freq,'once');assert.equal(saved.reconciliation.approvedBy,'Larry')
  assert.equal(forecast(finance.transactions,[bank]).get(today).remainingDelta,0)
  assert.equal(finance.transactions.filter(row=>txOccursOnDate(row,new Date('2026-11-28T12:00:00'))).length,0)
  assert.equal(finance.transactions.filter(row=>txOccursOnDate(row,new Date('2026-12-28T12:00:00'))).length,1)
  assert.deepEqual(result.changes[0].before.transactions,[recurring])
 }
})
