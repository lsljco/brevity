import test from 'node:test'
import assert from 'node:assert/strict'
import {buildSpendingAccountability} from './spendingAccountability.js'
import {applyBudgetTarget} from './budgetBreakdown.js'
import {buildMeetingPacket,meetingPacketText} from './meetingPackets.js'
import {normalizeActionOperation} from '../../netlify/lib/assistant-action-contract.mjs'
import {applyRecordOperation,resourceForOperation} from '../../netlify/lib/assistant-action-executor.mjs'
const accounts=[{id:'a',name:'Operating',type:'checking',plaidAccountId:'bank',plaidType:'depository',plaidSubtype:'checking',balance:1000}]
const tx=(id,date,amount,category='Food',extra={})=>({id,date,amount,category,accountId:'bank',name:id,...extra})
const plan={id:'groceries',acct:'a',name:'Groceries',cat:'Food',type:'expense',amount:100,freq:'monthly',start:'2026-01-01'}
const payload={lineId:'a:groceries',recordId:'groceries',accountId:'a',lineName:'Groceries',category:'Food',direction:'expense',year:2026,month:9,value:100}
const budget=applyBudgetTarget({},payload,{changedAt:'2026-09-30T12:00:00Z',actor:'Larry'})
const build=extra=>buildSpendingAccountability({accounts,scheduled:[plan],budget,period:{from:'2026-10-01',to:'2026-10-31'},...extra})
test('category allowance covers unscheduled purchases; only the excess is over budget',()=>{
 const m=build({actuals:[tx('g1','2026-10-10',80),tx('g2','2026-10-25',40),tx('u','2026-10-25',30,'Subscriptions')]})
 assert.equal(m.rows[0].classification,'budgeted');assert.equal(m.rows[1].classification,'over');assert.equal(m.rows[1].exceptionAmount,20)
 assert.deepEqual(m.totals,{unbudgeted:30,over:20,review:0})
})
test('weekly report accounts for earlier monthly consumption and never adds pending or transfers',()=>{
 const m=build({period:{from:'2026-10-25',to:'2026-10-31'},actuals:[tx('early','2026-10-10',80),tx('today','2026-10-25',40),tx('hold','2026-10-25',100,'Food',{pending:true}),tx('transfer','2026-10-25',900,'TRANSFER_OUT')]})
 assert.equal(m.rows.length,1);assert.equal(m.totals.over,20);assert.equal(m.pending.length,1);assert.equal(m.postedSpending,40)
})
test('reviewed decisions do not remove exceptions and budget amendments preserve baseline',()=>{
 const revised=applyBudgetTarget(budget,{...payload,value:200},{changedAt:'2026-10-25T12:00:00Z',actor:'Larry'})
 const m=build({budget:revised,actuals:[tx('g','2026-10-25',150)],reviews:{g:{status:'reviewed'}}})
 assert.equal(m.totals.over,50);assert.equal(m.rows[0].review.status,'reviewed');assert.equal(revised.targets.a['2026']['a:groceries'][9],200);assert.equal(revised.originalTargets.a['2026']['a:groceries'][9],100)
})
test('a new retroactive allocation does not erase previously unbudgeted purchases',()=>{
 const retro=applyBudgetTarget({},payload,{changedAt:'2026-10-25T12:00:00Z'})
 assert.equal(build({budget:retro,actuals:[tx('g','2026-10-20',70)]}).totals.unbudgeted,70)
})
test('all five meeting cadences include source transaction evidence in screen data and archive',()=>{
 for(const cadence of ['daily','weekly','monthly','quarterly','yearly']){
  const p=buildMeetingPacket({accounts,scheduled:[plan],budget,actuals:[tx('exception','2026-10-25',30,'Subscriptions')],cadence,mode:'current',now:new Date('2026-10-25T21:00:00Z')})
  assert.equal(p.spending.totals.unbudgeted,30,cadence);assert.match(meetingPacketText(p),/source exception/)
 }
})
test('source identity, review history and linked follow-up survive reviewed writes',()=>{
 const op=normalizeActionOperation({type:'finance.spending.review',targetId:'tx1',payload:{status:'reviewed',notes:'One-time exception'}})
 assert.equal(resourceForOperation(op),'shared:lslj_finance_v9')
 const state={accounts,transactions:[plan]},context={actor:'Larry',now:()=>new Date('2026-10-25T21:00:00Z')}
 const saved=applyRecordOperation(state,op,undefined,context).after
 const updated=applyRecordOperation(saved,{...op,payload:{status:'reduce',notes:'Review next month'}},undefined,context).after
 assert.equal(updated.spendingReviews.tx1.history.length,2);assert.deepEqual(updated.accounts,accounts);assert.deepEqual(updated.transactions,[plan])
 const create=normalizeActionOperation({type:'meeting.action.create',payload:{text:'Review charge',owner:'Larry',due:'2026-10-28',status:'open',cadence:'daily',transactionId:'tx1'}})
 const meeting=applyRecordOperation({},create,()=> 'followup',context).after
 assert.equal(meeting.openActions[0].transactionId,'tx1')
 const outcome=normalizeActionOperation({type:'meeting.action.update',targetId:'followup',payload:{verifiedResult:'Cancellation confirmation received; no refund yet.',status:'done'}})
 assert.equal(applyRecordOperation(meeting,outcome,undefined,context).after.openActions[0].verifiedResult,'Cancellation confirmation received; no refund yet.')
})
test('a complete monthly net-cash-flow bridge reconciles favorable and unfavorable variances exactly',()=>{
 const income={id:'income',acct:'a',name:'Salary',type:'income',amount:1000,freq:'monthly',start:'2026-01-01'}
 const b=applyBudgetTarget(budget,{...payload,lineId:'a:income',recordId:'income',lineName:'Salary',direction:'income',category:'Income',value:1000},{changedAt:'2026-09-30T12:00:00Z'})
 const m=build({today:'2026-11-01',scheduled:[plan,income],budget:b,actuals:[tx('salary','2026-10-20',-900,'INCOME'),tx('food','2026-10-20',80),tx('subscription','2026-10-25',30,'Subscriptions'),tx('refund','2026-10-25',-10,'REFUND')]})
 assert.equal(build({today:'2026-10-25',scheduled:[plan,income],budget:b}).bridge,null)
 assert.equal(m.bridge.target,900);assert.equal(m.bridge.actual,800);assert.equal(m.bridge.gap,100)
 assert.equal(m.bridge.income+m.bridge.unbudgeted+m.bridge.budgetedVariance+m.bridge.otherInflows+m.bridge.unexplained,m.bridge.gap)
})

test('Prosper projection keeps its allocation when unrelated debt spending occurs earlier',()=>{
 const prosper={id:'prosper',acct:'a',name:'LJ Prosper Loan Payment',cat:'Debt',type:'expense',amount:904.03,freq:'once',start:'2026-10-05'}
 const other={...prosper,id:'other',name:'Other obligation',amount:282,start:'2026-10-20'}
 const result=build({budget:{},scheduled:[prosper,other],actuals:[tx('early','2026-10-01',593,'Debt'),tx('prosper-bank','2026-10-05',904.03,'Debt',{name:'Prosper Marketplace'})]})
 assert.equal(result.rows[1].classification,'planned')
 assert.equal(result.rows[1].matchedPlanId,'prosper')
 assert.equal(result.rows[1].exceptionAmount,0)
 assert.equal(result.rows[0].exceptionAmount,311)
 assert.equal(result.totals.over,311)
 assert.equal(result.postedSpending,1497.03)
})
test('changed merchant amount remains matched and only the uncovered variance is over budget',()=>{
 const prosper={id:'prosper',acct:'a',name:'LJ Prosper Loan Payment',cat:'Debt',type:'expense',amount:904.03,freq:'once',start:'2026-10-05'}
 for(const amount of [850,1000]) {
  const result=build({budget:{},scheduled:[prosper],actuals:[tx('posted','2026-10-07',amount,'Other',{name:'Prosper Marketplace'})]})
  assert.equal(result.rows[0].matchedPlanId,'prosper')
  assert.equal(result.rows[0].category,'Debt')
  assert.equal(result.rows[0].classification,amount<904.03?'planned':'over')
  assert.equal(result.rows[0].exceptionAmount,amount<904.03?0:95.97)
 }
})
test('duplicate payments and unrelated vendors cannot silently settle one projection',()=>{
 const prosper={id:'prosper',acct:'a',name:'LJ Prosper Loan Payment',cat:'Debt',type:'expense',amount:904.03,freq:'once',start:'2026-10-05'}
 const posted=tx('posted','2026-10-05',904.03,'Debt',{name:'Prosper Marketplace'})
 for(const actuals of [[posted,{...posted,id:'duplicate'}],[{...posted,accountId:'different'}],[{...posted,name:'Other Loan Payment'}],[{...posted,pending:true}]]) {
  const result=build({budget:{},scheduled:[prosper],actuals})
  assert.ok([...result.rows,...result.pending].every(row=>!row.matchedPlanId))
 }
})


test('a reviewed budget-line assignment takes precedence over an inferred merchant match',()=>{
 const merchant={...plan,name:'Prosper',amount:100,cat:'Debt'}
 const assigned={...plan,id:'assigned',name:'Reviewed household allowance',cat:'Household',amount:100}
 const result=build({budget:{},scheduled:[merchant,assigned],actuals:[tx('posted','2026-10-01',90,'Debt',{name:'Prosper',budgetLineId:'a:assigned'})]})
 assert.equal(result.rows[0].category,'Household')
 assert.equal(result.rows[0].matchedPlanId,null)
 assert.equal(result.rows[0].exceptionAmount,0)
})


test('small fees and generic merchant words do not settle a projected bill',()=>{
 const bill={...plan,name:'Kennesaw State tuition',cat:'Family',amount:791.25,freq:'once',start:'2026-10-05'}
 for(const charge of [tx('fee','2026-10-05',25,'Other',{name:'Kennesaw State U RETURN FEE'}),tx('tiny','2026-10-05',2.99,'Other',{name:'Kennesaw State tuition'}),tx('other','2026-10-05',791.25,'Other',{name:'Other University'})]){
  const result=build({budget:{},scheduled:[bill],actuals:[charge]})
  assert.equal(result.rows[0].matchedPlanId,null)
 }
 const result=build({budget:{},scheduled:[{...bill,name:'HOA Dues',amount:1375}],actuals:[tx('fee','2026-10-05',2.99,'Other',{name:'ACCT INTEGRATORS Assn Dues'})]})
 assert.equal(result.rows[0].matchedPlanId,null)
})

import {applyTransactionRules,acceptedByRule} from './transactionRules.js'
test('selected accounts exclude other and unknown sources before reconciliation',()=>{
 const allAccounts=[...accounts,{...accounts[0],id:'b',plaidAccountId:'personal'}]
 const actuals=['bank','personal','unknown'].map(accountId=>tx(accountId,'2026-10-10',40,'Food',{accountId}))
 const scoped=build({allAccounts,actuals})
 assert.deepEqual(scoped.rows.map(r=>r.id),['bank'])
 assert.equal(scoped.totals.review,0)
 assert.equal(build({accounts:allAccounts,actuals}).totals.review,40)
 assert.equal(build({allAccounts:[...accounts,{...accounts[0],id:'duplicate'}],actuals}).rows.length,0)
})
test('rule acceptance and forecast coverage are independent',()=>{
 const rule=value=>({conditions:{merchantName:{on:true,match:'exactly',value:'Starbucks'}},actions:{updateCategory:{on:true,value}}})
 const input=tx('Starbucks','2026-10-15',25,'Uncategorized')
 const row=applyTransactionRules(input,[rule('Coffee Shop')],accounts,[])
 const opts={budget:{},actuals:[row],categoryCatalog:[{name:'Coffee Shop',aliases:['Coffee']}],scheduled:[{...plan,name:'Coffee Shop',cat:'Other'}]}
 const result=build(opts).rows[0]
 assert.equal(result.categoryStatus,'Accepted by rule')
 assert.equal(result.classification,'budgeted')
 assert.equal(result.budget,100)
 assert.equal(build({...opts,scheduled:[{...plan,name:'Beverages',cat:undefined,category:'Coffee'}]}).rows[0].budget,100)
 const outside=build({...opts,scheduled:[]}).rows[0]
 assert.equal(outside.classification,'unbudgeted')
 assert.equal(outside.categoryStatus,'Accepted by rule')
 for(const change of [{pending:true},{type:'transfer'},{category:'Shopping'},{_categorySource:'reviewed'},{_ruleAppliedCategory:undefined}])assert.equal(acceptedByRule({...row,...change}),false)
 const conflict=applyTransactionRules(input,[rule('Coffee Shop'),rule('Food')],accounts,[])
 assert.equal(acceptedByRule(conflict),false)
 assert.equal(build({...opts,actuals:[conflict]}).rows[0].classification,'review')
})

import {buildOutstandingCashForecast} from './outstandingCashForecast.js'
test('separate home, umbrella and auto premiums for one carrier by Accounting category',()=>{
 const names=["Homeowner’s Insurance","Traveler's Umbrella Policy","Traveler's Auto Insurance"]
 const accountingCategories=['Home Insurance','Umbrella Insurance','Auto Insurance',"Homeowner's Insurance",'Insurance']
 const scheduled=names.map((name,i)=>({...plan,name,id:'premium'+i,cat:'Housing',freq:'once',start:'2026-10-14',amount:[3219.68,90.41,381.17][i]}))
 const actuals=accountingCategories.slice(0,3).map((category,i)=>tx('paid'+i,'2026-10-14',[3219.68,90.59,381.17][i],category,{name:'Travelers Insurance',_categoryResolved:true,_categorySource:'reviewed'}))
 const report=build({scheduled,accountingCategories,actuals,budget:{}})
 assert.deepEqual(report.rows.map(r=>r.budget),[3219.68,90.41,381.17])
 assert.deepEqual(report.totals,{over:0.18,review:0,unbudgeted:0})
 const remaining=patch=>buildOutstandingCashForecast(accounts,[scheduled[0]],[{...actuals[0],...patch}],{today:'2026-10-14',days:1,pastDays:2,reconcile:true}).get('2026-10-14').remainingDelta
 assert.equal(remaining({}),0)
 for(const patch of [{category:'Auto Insurance'},{amount:381.17},{date:'2026-10-13'}])assert.equal(remaining(patch),-3219.68)
})
