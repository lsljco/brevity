import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOutstandingCashForecast } from './outstandingCashForecast.js'
import { today0, toISO, addDays } from './projection.js'
const today = toISO(today0())
const date = days => toISO(addDays(today0(), days))
const account = { id:'cash', type:'checking', balance:3225, plaidCurrentBalance:4600, plaidAccountId:'bank', plaidType:'depository', plaidSubtype:'checking' }
const hoa = { id:'hoa', name:'HOA Dues', acct:'cash', amount:1375, type:'expense', freq:'once', start:today }
const actual = { id:'a', name:'HOA Dues', amount:1375, accountId:'bank', date:today, pending:false }
const forecast = (plans=[hoa], bank=[], accounts=[account]) => buildOutstandingCashForecast(accounts, plans, bank, { days:10, pastDays:20 })
test('HOA remains outstanding: current 4600, projected 3225, propagated tomorrow', () => {
  const result = forecast()
  assert.equal(result.get(today).currentBalance,4600)
  assert.equal(result.get(today).bal,3225)
  assert.equal(result.get(date(1)).bal,3225)
})
test('posted HOA already reflected in current balance is not deducted again', () => {
  assert.equal(forecast([hoa],[actual]).get(today).bal,4600)
})
test('pending HOA is applied once against current, not available balance', () => {
  const result=forecast([hoa],[{...actual,pending:true}]).get(today)
  assert.equal(result.pendingDelta,-1375)
  assert.equal(result.remainingDelta,0)
  assert.equal(result.bal,3225)
})
test('superseded pending ID and duplicate bank rows cannot subtract twice', () => {
  const posted={...actual,id:'posted',pendingTransactionId:'a'}
  assert.equal(forecast([hoa],[{...actual,pending:true},posted,posted]).get(today).bal,4600)
})
test('income adds only while not posted, pending income counted once', () => {
  const plan={...hoa,id:'pay',name:'Payroll',type:'income',amount:800}
  const bank={...actual,name:'Payroll',amount:-800}
  assert.equal(forecast([plan]).get(today).bal,5400)
  assert.equal(forecast([plan],[bank]).get(today).bal,4600)
  assert.equal(forecast([plan],[{...bank,pending:true}]).get(today).bal,5400)
})
test('same amount alone or wrong account never means cleared', () => {
  assert.equal(forecast([hoa],[{...actual,name:'Different vendor'}]).get(today).bal,3225)
  assert.equal(forecast([hoa],[{...actual,accountId:'other'}]).get(today).bal,3225)
})
test('early posting realizes the future occurrence without subtracting again', () => {
  assert.equal(forecast([{...hoa,start:date(2)}],[actual]).get(date(2)).bal,4600)
})
test('one bank ID cannot realize two ambiguous scheduled items', () => {
  const result=forecast([hoa,{...hoa,id:'other'}],[actual]).get(today)
  assert.equal(result.bal,1850)
  assert.equal(result.unmatchedCount,2)
})
test('weekly recurrence matches exact date without consuming next week', () => {
  const result=forecast([{...hoa,freq:'weekly'}],[actual])
  assert.equal(result.get(today).bal,4600)
  assert.equal(result.get(date(7)).bal,3225)
})
test('old pending activity carries forward but a missing historical match is not proof of an unpaid bill', () => {
  assert.equal(forecast([{...hoa,start:date(-3)}],[{...actual,date:date(-3),pending:true}]).get(today).bal,3225)
  assert.equal(forecast([{...hoa,start:date(-3)}],[]).get(today).bal,4600)
})
test('historical unmatched payroll cannot inflate either forecast mode', () => {
  const oldPay={...hoa,id:'old-pay',name:'Payroll',amount:60000,type:'income',start:date(-10)}
  for (const reconcile of [false,true]) {
    const result=buildOutstandingCashForecast([account],[hoa,oldPay],[],{days:2,pastDays:20,reconcile,closingBalances:{[date(-1)]:4600}}).get(today)
    assert.equal(result.bal,3225)
    assert.equal(result.unresolvedPastCount,1)
    assert.equal(result.overdueDelta,0)
  }
})
test('unlinked balance is qualified and pending holds are not deducted again', () => {
  const point=forecast([hoa],[{...actual,pending:true}],[{...account,plaidCurrentBalance:undefined}]).get(today)
  assert.equal(point.bal,3225)
  assert.equal(point.ledgerComplete,false)
  assert.equal(point.pendingExcluded,1)
})
test('transfers count the remaining in-scope leg only', () => {
  const destination={...account,id:'save',type:'savings',plaidSubtype:'savings',plaidAccountId:'savings',balance:1000,plaidCurrentBalance:1000}
  const plan={...hoa,type:'transfer',transferTo:'save',name:'Savings transfer',amount:200}
  const out={...actual,name:plan.name,amount:200}
  assert.equal(forecast([plan],[],[account,destination]).get(today).bal,5600)
  assert.equal(forecast([plan],[out],[account,destination]).get(today).bal,5800)
  assert.equal(forecast([plan],[out,{...out,id:'in',amount:-200,accountId:'savings'}],[account,destination]).get(today).bal,5600)
})


test('plan starts at yesterday actual close and includes all scheduled activity', () => {
  const plan=buildOutstandingCashForecast([account],[hoa],[actual],{days:2,pastDays:2,reconcile:false,closingBalances:{[date(-1)]:5000}})
  assert.equal(plan.get(today).openingBalance,5000)
  assert.equal(plan.get(today).openingSource,'verified-close')
  assert.equal(plan.get(today).bal,3625)
  assert.equal(plan.get(date(1)).bal,3625)
})
test('switching to bank reconciliation changes calculation, not just display', () => {
  const options={days:2,pastDays:2,closingBalances:{[date(-1)]:5000}}
  const planned=buildOutstandingCashForecast([account],[hoa],[actual],{...options,reconcile:false})
  const reconciled=buildOutstandingCashForecast([account],[hoa],[actual],{...options,reconcile:true})
  assert.equal(planned.get(today).bal,3625)
  assert.equal(reconciled.get(today).bal,4600)
})
test('unique same-day vendor matches actual amount variance without double deduction', () => {
  const result=forecast([hoa],[{...actual,amount:1380}]).get(today)
  assert.equal(result.bal,4600)
  assert.equal(result.realization[0].statuses[0].actualAmount,1380)
})
test('estimated opening reverses today posted activity, but excludes pending', () => {
  const result=buildOutstandingCashForecast([account],[hoa],[actual,{...actual,id:'hold',pending:true,amount:50}],{days:1,pastDays:2,reconcile:false}).get(today)
  assert.equal(result.openingBalance,5975)
  assert.equal(result.openingSource,'estimated-opening')
  assert.equal(result.bal,4600)
})
test('past pending or paid-today obligations are not automatically rescheduled in planned mode', () => {
  for(const bank of [[actual],[{...actual,pending:true,date:date(-1)}]]) {
    const result=buildOutstandingCashForecast([account],[{...hoa,start:date(-1)}],bank,{days:1,pastDays:2,reconcile:false,closingBalances:{[date(-1)]:5000}}).get(today)
    assert.equal(result.overdueDelta,0)
    assert.equal(result.bal,5000)
  }
})
test('canceled/skipped occurrences do not become overdue', () => {
  assert.equal(forecast([{...hoa,start:date(-1),skips:[date(-1)]}]).get(today).overdueDelta,0)
})
test('historical intraday observations remain estimates and respect selected account identity', () => {
  const balanceHistory=[{date:date(-1),capturedAt:'2026-10-08T20:00:00Z',kind:'intraday',balances:{bank:7000}}]
  const point=buildOutstandingCashForecast([account],[hoa],[],{days:1,pastDays:2,reconcile:false,balanceHistory}).get(today)
  assert.equal(point.openingBalance,7000)
  assert.equal(point.openingSource,'estimated-opening')
})
test('same-day payroll source names reconcile bank transfer descriptions and changed amounts once', () => {
  const names=['JS - Mativ Severance','JS CRH Oldcastle Income','LJ Genesco AP Payroll']
  const amounts=[3210,882,722]
  const plans=names.map((name,i)=>({...hoa,id:`pay-${i}`,name,type:'income',amount:amounts[i]}))
  const bankNames=['ACH Credit Mativ Severance','Transfer Pending Telephone OLB Credit from 849 to 200 JS - Old Castle Income','Transfer Pending Telephone OLB Credit from 248 to 200 LJ Genesco Income']
  const bankAmounts=[2766,885,684]
  const bank=bankNames.map((name,i)=>({...actual,id:`bank-${i}`,name,merchant_name:'Online Transfer',amount:-bankAmounts[i],pending:true}))
  const point=forecast(plans,bank).get(today)
  assert.equal(point.bal,4600+2766+885+684)
  assert.equal(point.remainingDelta,0)
  assert.equal(point.unmatchedCount,0)
  const posted=bank.map(row=>({...row,pending:false}))
  assert.equal(forecast(plans,posted).get(today).bal,4600)
})
test('generic income labels, ambiguous sources, other dates and conflicting vendors cannot reconcile changed amounts', () => {
  const plan={...hoa,name:'JS Genesco Payroll',type:'income',amount:722}
  const bank={...actual,name:'Transfer Genesco Income',amount:-684,pending:true}
  assert.equal(forecast([{...plan,name:'Payroll Income'}],[bank]).get(today).remainingDelta,722)
  assert.equal(forecast([plan,{...plan,id:'duplicate'}],[bank]).get(today).remainingDelta,1444)
  assert.equal(forecast([plan],[{...bank,date:date(-1)}]).get(today).remainingDelta,722)
  assert.equal(forecast([{...plan,vendorId:'a'}],[{...bank,vendorId:'b'}]).get(today).remainingDelta,722)
})

test('available balance anchors forecast without reapplying an asynchronous pending feed', () => {
  const cash={...account,plaidCurrentBalance:1000,plaidAvailableBalance:1600}
  const pending={...actual,id:'older-feed',amount:3500,pending:true,date:date(-1)}
  const point=forecast([], [pending], [cash]).get(today)
  assert.equal(point.anchorBalance,1600)
  assert.equal(point.currentBalance,1000)
  assert.equal(point.pendingDelta,0)
  assert.equal(point.bal,1600)
  assert.equal(point.anchorKind,'available')
  assert.equal(point.pendingActivity[0].delta,-3500)
  assert.equal(point.pendingActivity[0].applied,false)
})
test('available cash excludes matched pending plans but retains unmatched future obligations', () => {
  const cash={...account,plaidAvailableBalance:3225}
  const pending={...actual,pending:true}
  const result=forecast([hoa,{...hoa,id:'next',name:'Other bill',start:date(1),amount:200}],[pending],[cash])
  assert.equal(result.get(today).bal,3225)
  assert.equal(result.get(today).remainingDelta,0)
  assert.equal(result.get(date(1)).bal,3025)
})
test('mixed accounts apply pending only to current-balance accounts, including zero available', () => {
  const cash={...account,plaidAvailableBalance:0}
  const savings={...account,id:'savings',name:'Savings',plaidAccountId:'save',plaidCurrentBalance:500}
  const pending=[{...actual,pending:true},{...actual,id:'save-hold',accountId:'save',amount:50,pending:true}]
  const point=forecast([],pending,[cash,savings]).get(today)
  assert.equal(point.anchorKind,'mixed')
  assert.equal(point.anchorBalance,500)
  assert.equal(point.pendingDelta,-50)
  assert.equal(point.bal,450)
  assert.deepEqual(point.pendingActivity.map(row=>row.applied),[false,true])
})


test('prior-day pending income cannot inflate today’s plan or subsequent balances', () => {
  const cash={...account,balance:6898.22,plaidCurrentBalance:6898.22,plaidAvailableBalance:6898.22}
  const income=[882.39,721.90,2791.38].map((amount,i)=>({...hoa,id:`income-${i}`,name:`Employer ${i}`,type:'income',amount,start:date(-1)}))
  const bills=[791.25,336.36,320,300,150,90.41].map((amount,i)=>({...hoa,id:`bill-${i}`,name:`Bill ${i}`,amount}))
  const next={...hoa,id:'tomorrow',name:'Tomorrow expense',start:date(1),amount:6000}
  const original=structuredClone({cash,income,bills,next})
  for (const pending of [true,false]) {
    const bank=income.map((row,i)=>({...actual,id:`bank-${i}`,name:row.name,amount:-row.amount,pending,date:pending?date(-1):today}))
    const options={days:2,pastDays:2,reconcile:false,closingBalances:{[date(-1)]:6898.22}}
    const result=buildOutstandingCashForecast([cash],[...income,...bills,next],bank,options)
    assert.equal(result.get(today).remainingDelta,-1988.02)
    assert.equal(result.get(today).bal,4910.2)
    assert.equal(result.get(date(1)).bal,-1089.8)
    assert.equal(result.get(date(2)).bal,-1089.8)
    assert.equal(result.get(today).overdueDelta,0)
    // Available balance already incorporates holds: reconciliation must not
    // add the old payroll again either.
    const reconciled=buildOutstandingCashForecast([cash],[...income,...bills,next],bank,{...options,reconcile:true})
    assert.equal(reconciled.get(today).bal,4910.2)
  }
  assert.deepEqual({cash,income,bills,next},original)
})

test('generic LS income and unique exact payroll credit count once across bank states', () => {
  const plan={...hoa,name:'LS Income',type:'income',amount:8488}
  const bank={...actual,name:'Pending: Memo Credit GENESCO INC PAYROLL ACH Entry Memo Posted Today',amount:-8488}
  for (const pending of [true,false]) {
    const point=forecast([plan],[{...bank,pending}],[{...account,plaidAvailableBalance:6550.85}]).get(today)
    assert.equal(point.bal,6550.85)
    assert.equal(point.remainingDelta,0)
    assert.equal(point.realization[0].statuses[0].status,pending?'pending':'posted')
  }
  const currentOnly=forecast([plan],[{...bank,pending:true}]).get(today)
  assert.equal(currentOnly.bal,13088)
  assert.equal(currentOnly.remainingDelta,0)
})
test('generic payroll match rejects ambiguity, transfers, variance, wrong account and other dates', () => {
  const plan={...hoa,name:'LS Income',type:'income',amount:8488}
  const bank={...actual,name:'GENESCO INC PAYROLL',amount:-8488}
  for (const row of [ {...bank,name:'OLB Transfer GENESCO PAYROLL'}, {...bank,amount:-8487}, {...bank,accountId:'other'}, {...bank,date:date(-1)}, {...bank,name:'Refund PAYROLL'} ]) {
    assert.equal(forecast([plan],[row]).get(today).remainingDelta,8488)
  }
  assert.equal(forecast([plan,{...plan,id:'second'}],[bank]).get(today).remainingDelta,16976)
  assert.equal(forecast([plan],[bank,{...bank,id:'second'}]).get(today).remainingDelta,8488)
})

test('named payroll contribution replaces the estimate once even with bank transfer wording and a variance',()=>{
 const cash={...account,balance:744.01,plaidCurrentBalance:28.53,plaidAvailableBalance:744.01}
 const plan={...hoa,id:'pay',name:"NS - United Women's Health Income",type:'income',amount:719.48,freq:'weekly'}
 const credit={...actual,id:'pay-bank',name:'Pending: Telephone/OLB Transfer Credit from *111 to *222Nyla payroll',merchant_name:'Online Transfer',amount:-715.48,pending:true}
 for(const row of [credit,{...credit,pending:false}]){
  const result=forecast([plan],[row],[cash]);const point=result.get(today)
  assert.equal(point.bal,744.01);assert.equal(point.remainingDelta,0)
  assert.equal(point.realization[0].statuses[0].variance,-4)
  assert.equal(result.get(date(7)).bal,1463.49,'next paycheck remains projected')
 }
 const superseded={...credit,id:'pay-posted',pending:false,pendingTransactionId:credit.id}
 assert.equal(forecast([plan],[credit,superseded,superseded],[cash]).get(today).bal,744.01)
})
test('named payroll recognizes early arrival but rejects wrong contributor, account, large variance and ambiguous plans',()=>{
 const plan={...hoa,id:'pay',name:"NS - United Women's Health Income",type:'income',amount:719.48,start:date(2)}
 const bank={...actual,name:'Transfer from *111 to *222 Nylas Payroll',amount:-715.48}
 assert.equal(forecast([plan],[bank]).get(date(2)).remainingDelta,0)
 for(const row of [{...bank,name:'Transfer Terica payroll'},{...bank,accountId:'other'},{...bank,amount:-300},{...bank,name:'Nyla payroll reversal'}])assert.equal(forecast([plan],[row]).get(date(2)).remainingDelta,719.48)
 assert.equal(forecast([plan,{...plan,id:'ambiguous'}],[bank]).get(date(2)).remainingDelta,1438.96)
})

test('memo creditor payments and corrected payroll realize once against available cash', () => {
  const plans=[
    {...hoa,id:'loan',name:'LJ Prosper Loan Payment',amount:900},
    {...hoa,id:'card',name:'LJ - Capital One Payment',amount:620},
    {...hoa,id:'income',name:"NS - Women's Health Income",amount:450,type:'income'},
    {...hoa,id:'insurance',name:'LS - Protective Life Insurance',amount:50},
  ]
  const bank=[
    {id:'loan-bank',name:'Pending: Memo Debit PROSPER MARKETPL SR LT6 ACH Entry Memo Posted Today',amount:900},
    {id:'card-bank',name:'Pending: Memo Debit DISCOVER CAP ONE CRCARDPMT ACH Entry Memo Posted Today',amount:620},
    {id:'original-pay',name:'Telephone/OLB Transfer Credit from *150 to *200Nyla payroll',amount:-458},
    {id:'correction',name:'Telephone/OLB Transfer Debit from *200 to *150correction',amount:458},
    {id:'corrected-pay',name:'Telephone/OLB Transfer Credit from *150 to *200Nyla corrected payroll',amount:-450},
  ].map(row=>({...actual,...row,pending:true}))
  for(const pending of [true,false]){
    const result=forecast(plans,bank.map(row=>({...row,pending})),[{...account,plaidAvailableBalance:500}])
    const point=result.get(today)
    assert.equal(point.bal,450)
    assert.equal(point.remainingDelta,-50)
    assert.equal(point.realization.find(row=>row.id==='income').statuses[0].actualId,'corrected-pay')
    assert.equal(new Set(point.realization.flatMap(row=>row.statuses.map(s=>s.actualId).filter(Boolean))).size,3)
    assert.equal(result.get(date(1)).bal,450)
  }
  const currentOnly=forecast(plans,bank).get(today)
  assert.equal(currentOnly.bal,4600-900-620+450-50)
})
test('creditor memo matching rejects generic categories, conflicting vendors and ambiguous payments',()=>{
  const plan={...hoa,name:'LJ Capital One Payment',amount:620}
  const bank={...actual,name:'Memo Debit CAP ONE CRCARDPMT',amount:620,pending:true}
  assert.equal(forecast([plan],[bank]).get(today).remainingDelta,0)
  assert.equal(forecast([plan],[{...bank,date:date(-1)}]).get(today).remainingDelta,0)
  assert.equal(forecast([{...plan,vendorId:'one'}],[{...bank,vendorId:'two'}]).get(today).remainingDelta,-620)
  assert.equal(forecast([plan],[bank,{...bank,id:'duplicate'}]).get(today).remainingDelta,-620)
  assert.equal(forecast([plan,{...plan,id:'duplicate'}],[bank]).get(today).remainingDelta,-1240)
  assert.equal(forecast([plan],[{...bank,name:'Unrelated creditor'}]).get(today).remainingDelta,-620)
  assert.equal(forecast([{...plan,name:'Groceries'}],[{...bank,name:'Memo debit groceries'}]).get(today).realization[0].statuses[0].actualId,undefined)
})


test('rounded payroll realizes before same-employer variances without adding income already available',()=>{
 const plans=[
  {...hoa,id:'ls',name:'LS Income',type:'income',amount:8487.85},
  {...hoa,id:'lj',name:'LJ Genesco AP Payroll',type:'income',amount:721.90,freq:'weekly'},
  {...hoa,id:'js',name:'JS Old Castle Iincome',type:'income',amount:882.39,vendorId:'old-castle'},
  {...hoa,id:'groceries',name:'Groceries',amount:300},
  {...hoa,id:'fuel',name:'Gasoline / Fuel',amount:150},
  {...hoa,id:'tomorrow',start:date(1),amount:11736.88},
 ]
 const credits=[
  {...actual,id:'ls-bank',name:'Credit Genie',merchant_name:'Credit Genie',originalStatement:'Pending: Memo Credit GENESCO INC PAYROLL ACH Entry Memo Posted Today',amount:-8487.84},
  {...actual,id:'lj-bank',name:'Telephone/OLB Transfer Credit LJ Genesco Income',amount:-684.03},
  {...actual,id:'js-bank',name:'Telephone/OLB Transfer Credit JS Old Castle Income',amount:-885.27,vendorId:'old-castle'},
  {...actual,id:'personal-payroll',accountId:'personal',name:'GENESCO INC PAYROLL',amount:-721.89},
 ]
 const cash={...account,plaidCurrentBalance:3765.47,plaidAvailableBalance:13476.87}
 for(const pending of [true,false]){
  const result=forecast(plans,credits.map(row=>({...row,pending})),[cash])
  const point=result.get(today)
  assert.equal(point.bal,13026.87)
  assert.equal(point.remainingDelta,-450)
  assert.equal(result.get(date(1)).bal,1289.99)
  const ls=point.realization.find(r=>r.id==='ls'),lj=point.realization.find(r=>r.id==='lj')
  assert.equal(ls.statuses[0].actualId,'ls-bank')
  assert.equal(ls.statuses[0].variance,-.01)
  assert.equal(lj.statuses[0].actualId,'lj-bank')
  assert.equal(result.get(date(7)).remainingDelta,721.9)
 }
 // A posted replacement consumes its pending predecessor only once.
 const pending=credits.map(row=>({...row,pending:true}))
 const posted={...credits[0],id:'ls-posted',pending:false,pendingTransactionId:'ls-bank'}
 assert.equal(forecast(plans,[...pending,posted,posted],[cash]).get(today).bal,13026.87)
})

test('generic payroll penny tolerance stays same-day, unique and bounded',()=>{
 const plan={...hoa,name:'LS Income',type:'income',amount:8487.85}
 const credit={...actual,name:'GENESCO INC PAYROLL',amount:-8487.84}
 assert.equal(forecast([plan],[credit]).get(today).remainingDelta,0)
 for(const row of [{...credit,amount:-8487.83},{...credit,date:date(-1)},{...credit,accountId:'other'},{...credit,name:'Transfer GENESCO PAYROLL'},{...credit,name:'Payroll reversal'}])assert.equal(forecast([plan],[row]).get(today).remainingDelta,8487.85)
 assert.equal(forecast([plan,{...plan,id:'duplicate'}],[credit]).get(today).remainingDelta,16975.7)
 assert.equal(forecast([plan],[credit,{...credit,id:'duplicate'}]).get(today).remainingDelta,8487.85)
})

test('a unique insurance category covers the scheduled expense through pending and posted states', () => {
  const plan = { ...hoa, name:"Homeowner's Insurance", cat:'Housing', amount:3219.68 }
  const card = { ...hoa, id:'card', name:'Capital One', amount:200 }
  const hold = { ...actual, name:'Memo Debit TRAVELERS PER INSUR', category:'Homeowner’s Insurance', amount:3219.68, pending:true }
  const other = { ...actual, id:'other', name:'Amazon', amount:9.99, pending:true }
  const cash = { ...account, plaidCurrentBalance:3862.60 }
  const pending = forecast([plan,card], [hold,other], [cash]).get(today)
  assert.equal(pending.remainingDelta, -200)
  assert.equal(pending.bal, 432.93)
  assert.equal(pending.realization.find(row => row.id === plan.id).statuses[0].status, 'pending')
  const posted = { ...hold, id:'posted', pending:false, pendingTransactionId:hold.id }
  const cleared = forecast([plan,card], [hold,posted,other], [{ ...cash, plaidCurrentBalance:642.92 }]).get(today)
  assert.equal(cleared.bal, 432.93)
  assert.equal(cleared.realization.find(row => row.id === plan.id).statuses[0].status, 'posted')
  for (const change of [{ category:'Auto Insurance' }, { amount:3219.69 }, { date:date(-1) }, { accountId:'elsewhere' }, { name:'Transfer to savings' }]) {
    assert.equal(forecast([plan], [{ ...hold,...change }]).get(today).remainingDelta, -3219.68)
  }
  assert.equal(forecast([plan], [hold,{ ...hold,id:'duplicate' }]).get(today).remainingDelta, -3219.68)
  assert.equal(forecast([plan,{ ...plan,id:'duplicate' }], [hold]).get(today).remainingDelta, -6439.36)
})

test('abbreviated employer in a bank transfer consumes only the matching weekly income',()=>{
 const plan={...hoa,name:'JS CRH Income',type:'income',amount:882.39,freq:'weekly'}
 const credit={...actual,merchant_name:'Online Transfer',name:'Pending: 12/18/2026 - Telephone/OLB Transfer Credit OLB Transfer from *849 to *200JS - CRH Income',category:'TRANSFER_IN',amount:-885.27,pending:true}
 const first=forecast([plan],[credit])
 assert.equal(first.get(today).remainingDelta,0)
 assert.equal(first.get(today).bal,5485.27)
 assert.equal(first.get(today).realization[0].statuses[0].status,'pending')
 assert.equal(first.get(date(7)).remainingDelta,882.39)
 const posted={...credit,id:'posted',pending:false,pendingTransactionId:credit.id,name:'OLB Transfer from *849 to *200 JS CRH Income'}
 const cleared=forecast([plan],[credit,posted],[{...account,plaidCurrentBalance:5485.27}]).get(today)
 assert.equal(cleared.bal,5485.27)
 assert.equal(cleared.remainingDelta,0)
 assert.equal(cleared.realization[0].statuses[0].actualId,'posted')
 assert.equal(forecast([{...plan,name:'JS IBM Income'}],[{...credit,name:'Transfer *200JS - IBM Income'}]).get(today).remainingDelta,0)
 for(const row of [{...credit,name:'LJ CRH Income'},{...credit,name:'JS CRHOLD Income'},{...credit,name:'JS CRH Income reversal'},{...credit,amount:-1085},{...credit,amount:885.27},{...credit,accountId:'other'},{...credit,name:'Other payroll',amount:-882.39}])
  assert.equal(forecast([plan],[row]).get(today).remainingDelta,882.39)
 assert.equal(forecast([plan],[credit,{...credit,id:'second'}]).get(today).remainingDelta,882.39)
})
