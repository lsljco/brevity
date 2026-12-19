import test from 'node:test'
import assert from 'node:assert/strict'
import {displayPlan,identifyBankCategory} from './financeIdentity.js'
import {buildOutstandingCashForecast} from './outstandingCashForecast.js'
import {dashboardMonthOutlook,ledgerBudgetedIds} from './dashboardMonthOutlook.js'
import {buildExceptionMatchReport} from './exceptionDecisions.js'
import {isTransferTransaction} from './reportingData.js'
import {meetingBudgetActual} from './meetingBudgetActual.js'
const accounts=['a','b'].map(id=>({id,type:'checking',plaidAccountId:'bank'+id,plaidType:'depository',plaidSubtype:'checking',balance:500,plaidCurrentBalance:500}))
const today='2026-06-12',month='2026-06',from=month+'-01'
const plan=(name,amount,start,id=name,acct='a')=>({name,amount,start,id,acct,type:'expense',freq:'once'})
const debit=(name,amount,category,id=name)=>({name,amount,category,date:today,id,accountId:'banka'})
const model=(scheduled,actuals)=>({accounts,scheduled,actuals,today,month,from})
const project=m=>buildOutstandingCashForecast(accounts,m.scheduled,m.actuals,{today,days:30,pastDays:20,reconcile:true})
test('pooled spending follows each account and period, with no phantom past bills',()=>{
 const plans=[plan('Groceries',60,from),plan('Groceries',70,'2026-06-15','later'),plan('Groceries',20,'2026-06-15','other','b'),plan('Gasoline / Fuel',25,'2026-06-15')]
 const purchase=debit('market',80,'Groceries')
 const fuel=debit('pump',4,'Gas/Fuel')
 const m=model(plans,[purchase,purchase,{...fuel,pending:true},{...purchase,id:'previous',date:'2026-05-31'},debit('OLB Transfer',70,'Groceries'),debit('cafe',20,'Food & Dining'),{...purchase,id:'deleted',_deleted:true}])
 const p=project(m)
 assert.deepEqual(p.get('2026-06-15').realization.map(r=>r.delta).sort((a,b)=>a-b),[-50,-21,-20])
 assert.equal(p.get('2026-06-15').bal,905)
 assert.equal(dashboardMonthOutlook(m).overdue.length,0)
 assert.deepEqual([...ledgerBudgetedIds(m)].sort(),['market','pump'])
 assert.equal(dashboardMonthOutlook(m).outlook.expense,195)
})
test('hold replaced by final bank row only consumes once',()=>{
 const hold={...debit('pump',10,'Gas/Fuel'),pending:true}
 const m=model([plan('Gasoline / Fuel',40,today)],[hold,{...hold,id:'settled',pending:false,amount:15,pendingTransactionId:hold.id}])
 assert.equal(project(m).get(today).remainingDelta,-25)
 assert.equal(dashboardMonthOutlook(m).outlook.expense,40)
})
test('unique variable debits require matching service, owner, date and account',()=>{
 for(const [name,n,merchant,amount,category,start] of [
  ['TS - Capital One CC payment',100,'CAPITAL ONE CRCARDPMT Terica',134,'Credit Cards',today],
  ['Constellation Natural Gas',100,'Constellation',113,'Natural Gas','2026-06-11'],
  ["Traveler's Umbrella Policy",100,'Travelers Insurance',101,'Umbrella Insurance','2026-06-10'],
  ['Peacock (1)',10,'Peacock',16,'Subscriptions','2026-06-11'],
  ['Lifetime Fitness - Club',70,'LifeCafe at Life Time',70,'Gym Membership',today]
 ]){
  const p=plan(name,n,start),t=debit(merchant,amount,category)
  const delta=rows=>project(model([p],rows)).get(start).realization[0].delta
  assert.equal(delta([t]),0,name)
  assert.equal(delta([{...t,accountId:'bankb'}]),-n)
  assert.equal(delta([t,{...t,id:'second'}]),-n)
 }
})
test('smaller card payments stay open for review and a different owner cannot clear them',()=>{
 const p=plan('TS Capital One',100,today),t=debit('Capital One CRCARDPMT Terica',89,'Credit Cards')
 assert.equal(buildExceptionMatchReport(model([p],[t])).suggestions.length,1)
 assert.equal(project(model([p],[t])).get(today).remainingDelta,-11)
 assert.equal(project(model([p],[{...t,name:'Capital One CRCARDPMT Lorenzo',amount:100}])).get(today).remainingDelta,-100)
})
test('specific categories preserve reviewed data and cash transfer direction',()=>{
 const t=debit('Kroger Fuel',15,'Food')
 assert.equal(identifyBankCategory(t).category,'Gas/Fuel')
 assert.equal(identifyBankCategory({...t,_acceptedCategory:'Food'}).category,'Food')
 assert.equal(displayPlan({...plan('JS CRH Income',10,today),type:'income',cat:'Housing'}).cat,'JS - Old Castle Income')
 assert.equal(isTransferTransaction(identifyBankCategory(debit('PAYPAL PURCHASE',10,'TRANSFER_OUT'))),false)
 assert.equal(isTransferTransaction(identifyBankCategory(debit('OLB Transfer JS CRH Income',-10,'TRANSFER_IN'))),true)
})
test('all-bank posted mode includes unlinked payroll without assigning it to a forecast account',()=>{
 const row={...debit('Payroll',-100,'Income'),accountId:'unknown'}
 const m=model([],[row])
 assert.equal(dashboardMonthOutlook(m).actual.income,0)
 assert.equal(dashboardMonthOutlook({...m,ledger:[row,row]}).actual.income,100)
})
test('meeting budget displays planned grocery and posted grocery in the same row',()=>{
 const m=model([{...plan('Groceries',30,today),cat:'Food'}],[debit('market',12,'Groceries')])
 const row=meetingBudgetActual(m,month,today).rows.find(r=>r.category==='Groceries')
 assert.equal(row.budget,30)
 assert.equal(row.posted,12)
})
test('same-day bill aliases require evidence for the service and amount',()=>{
 const p=plan('Care Credit (Synchrony)',62,today)
 const t=debit('Synchrony',62,'Care Credit / Synchrony')
 assert.equal(project(model([p],[t])).get(today).realization[0].delta,0)
 assert.equal(project(model([p],[{...t,category:'Retail'}])).get(today).realization[0].delta,-62)
})
