import test from 'node:test'
import assert from 'node:assert/strict'
import {dashboardMonthOutlook,outlookSeries,ledgerBudgetedIds} from './dashboardMonthOutlook.js'
const accounts=[{id:'a',type:'checking',plaidType:'depository',plaidSubtype:'checking',name:'Cash',balance:1000,plaidAccountId:'bank',plaidCurrentBalance:1000}]
const plans=[{id:'salary',name:'Employer payroll',type:'income',amount:2000,acct:'a',freq:'once',start:'2026-11-20'},{id:'bill',name:'Utility',type:'expense',amount:300,acct:'a',freq:'once',start:'2026-11-22'}]
const row=(id,date,amount,name,pending=false)=>({id,date,amount,name,pending,accountId:'bank'})
const model=(actuals,scheduled=plans)=>dashboardMonthOutlook({accounts,scheduled,actuals,month:'2026-11',today:'2026-11-14'})
test('combines posted actuals with the remaining monthly schedule',()=>{const m=model([row('income','2026-11-03',-500,'Old salary'),row('expense','2026-11-04',820.61,'Purchase')]);assert.equal(m.actual.net,-320.61);assert.equal(m.remaining.net,1700);assert.equal(m.outlook.net,1379.39)})
test('early posted income replaces its matching future occurrence',()=>{const m=model([row('income','2026-11-14',-2000,'Employer payroll')]);assert.equal(m.outlook.income,2000);assert.equal(m.remaining.income,0)})
test('pending matched charge counted once; overdue stays explicit',()=>{const scheduled=[{...plans[1],start:'2026-11-14'},{...plans[0],start:'2026-11-01'}];const m=model([row('pending','2026-11-14',300,'Utility',true)],scheduled);assert.equal(m.outlook.expense,300);assert.equal(m.overdue.length,1);assert.equal(m.endBalance,700);assert.equal(m.endBalanceProvisional,true);assert.equal(m.overdueNet,2000)})
test('posted replaces superseded pending; transfers excluded',()=>{const p=row('pending','2026-11-14',300,'Utility',true),a={...row('posted','2026-11-14',300,'Utility'),pendingTransactionId:'pending'};const m=model([p,a,{...row('transfer','2026-11-14',900,'Transfer'),type:'transfer'}],[{...plans[1],start:'2026-11-14'}]);assert.equal(m.outlook.expense,300);assert.equal(m.remaining.expense,0)})
test('past matched expenses use actual amounts and do not remain overdue',()=>{const m=model([row('paid','2026-11-03',350,'Utility')],[{...plans[1],start:'2026-11-03'}]);assert.equal(m.outlook.expense,350);assert.equal(m.remaining.expense,0);assert.equal(m.overdue.length,0)})
test('duplicate bank IDs and other accounts do not inflate actuals',()=>{const a=row('paid','2026-11-03',350,'Utility');const m=model([a,a,{...row('outside','2026-11-04',900,'Purchase'),accountId:'other'}],[]);assert.equal(m.actual.expense,350)})
test('historical month reports posted activity without rolling overdue plans forward',()=>{const m=dashboardMonthOutlook({accounts,scheduled:plans,actuals:[row('paid','2026-11-03',350,'Utility')],month:'2026-11',today:'2026-12-14'});assert.equal(m.outlook.net,-350);assert.equal(m.remaining.net,0);assert.equal(m.endBalance,null)})
test('selected month excludes activity outside its dates',()=>{const m=model([row('prior','2026-10-31',-900,'Payroll'),row('future','2026-12-01',-900,'Payroll')],[]);assert.equal(m.actual.income,0);assert.equal(m.outlook.income,0)})

test('month-end excludes posted actuals and keeps overdue expense impact separate',()=>{
 const m=model([row('posted','2026-11-02',100,'Shopping')],[...plans,{...plans[1],id:'old',name:'Old bill',start:'2026-11-01',amount:50}])
 assert.equal(m.endBalance,2700);assert.equal(m.overdueNet,-50);assert.equal(m.endBalanceProvisional,true)
})
test('available balance pending holds are not subtracted twice',()=>{
 const m=dashboardMonthOutlook({accounts:[{...accounts[0],plaidAvailableBalance:700}],scheduled:[{...plans[1],start:'2026-11-14'}],actuals:[row('hold','2026-11-14',300,'Utility',true)],month:'2026-11',today:'2026-11-14'})
 assert.equal(m.endBalance,700);assert.equal(m.endBalanceProvisional,false)
})
test('canonical projection is preserved and absent endpoints stay unavailable',()=>{
 const args={accounts,scheduled:plans,actuals:[],month:'2026-11',today:'2026-11-14'}
 assert.equal(dashboardMonthOutlook({...args,projection:new Map([['2026-11-30',{bal:1234}]])}).endBalance,1234)
 assert.equal(dashboardMonthOutlook({...args,projection:new Map()}).endBalance,null)
 assert.equal(dashboardMonthOutlook({...args,accounts:[]}).endBalance,null)
})

test('overdue plans remain reviewable without duplicating posted expenses in totals, details or chart', () => {
  const bill = (id, name, start, amount) => ({ ...plans[1], id, name, start, amount })
  const scheduled = [
    bill('home', "Homeowner's Insurance", '2026-12-14', 3219.68),
    bill('gym', 'Lifetime Fitness - LSLJ', '2026-12-01', 349),
    bill('old', 'Unconfirmed utility', '2026-12-07', 282),
    bill('next', 'Auto insurance', '2026-12-20', 381.17),
    { ...plans[0], start:'2026-12-02' },
  ]
  const actuals = [
    row('insurance', '2026-12-14', 3219.68, 'Travelers Insurance'),
    row('fitness', '2026-12-01', 349, 'LifeCafe at Life Time'),
    row('hold', '2026-12-16', 10, 'Shop', true),
  ]
  const today = '2026-12-16'
  const m = dashboardMonthOutlook({accounts,scheduled,actuals,month:'2026-12',today})
  assert.equal(m.actual.expense, 3568.68)
  assert.equal(m.remaining.expense, 391.17)
  assert.equal(m.outlook.expense, 3959.85)
  assert.equal(m.outlook.income, 0)
  assert.equal(m.original.expense, 4231.85)
  assert.equal(m.expected.length, 2)
  assert.ok(m.overdue.some(item => item.name === 'Unconfirmed utility'))
  assert.equal(outlookSeries(m,today).at(-1).outlook, m.outlook.net)
})
test('budgeted flags follow individual projections and bank matches only',()=>{
 const scheduled=[{...plans[1],start:'2026-11-14'},plans[0]]
 const m=model([
   row('paid','2026-11-14',-2000,'Employer payroll'),
   row('charge','2026-11-14',300,'Utility',true),
   row('other','2026-11-03',300,'Other'),
   row('extra','2026-11-13',40,'Purchase',true)
 ],scheduled)
 assert.deepEqual(m.posted.map(t=>t.budgeted),[true,false])
 assert.deepEqual(m.expected.map(t=>t.budgeted),[true,false])
 assert.equal(m.outlook.expense,640)
 assert.deepEqual(model([]).expected.map(t=>t.budgeted),[true,true])
})
test('historical posted expenses retain schedule matches and deposits alone are unbudgeted',()=>{
 const actuals=[row('paid','2026-11-22',300,'Utility'),row('extra','2026-11-24',-40,'Deposit')]
 const m=dashboardMonthOutlook({accounts,scheduled:plans,actuals,month:'2026-11',today:'2026-12-04'})
 assert.deepEqual(m.posted.map(t=>t.budgeted),[true,false])
 assert.equal(m.expected.length,0)
 assert.equal(m.outlook.net,-260)
})

test('unique past service charges use the posted row only and keep other policies separate',()=>{
 const scheduled=[{...plans[1],start:'2026-11-10',name:"Homeowner's Insurance"},{...plans[1],id:'auto',name:'Auto Insurance',amount:120},{...plans[1],id:'gym',start:'2026-11-10',name:'Lifetime Fitness',amount:85}]
 const paid=row('p','2026-11-10',300,'Travelers Insurance')
 const m=model([paid,row('gym','2026-11-10',85,'LifeCafe at Life Time')],scheduled)
 assert.deepEqual(m.posted.map(t=>t.budgeted),[true,true])
 assert.equal(m.overdue.length,0)
 assert.equal(m.outlook.expense,505)
 for(const rows of [[paid,{...paid,id:'second'}],[{...paid,name:'Travelers Auto Insurance'}],[{...paid,name:'Unrelated'}]]){
   assert.ok(model(rows,scheduled).posted.every(t=>!t.budgeted))
 }
})

test('ledger checks use dashboard matches across months and exclude unmatched and superseded bank rows',()=>{
 const scheduled=[...plans,{...plans[1],id:'policy',name:"Homeowner's Insurance",amount:1200,start:'2026-12-14'}]
 const actuals=[row('old','2026-11-22',300,'Utility'),row('hold','2026-12-14',1200,'Travelers Insurance',true),
   {...row('posted','2026-12-14',1200,'Travelers Insurance'),pendingTransactionId:'hold'},
   row('other','2026-12-14',34,'Restaurant'),row('pay','2026-11-20',-2000,'Employer payroll')]
 const opts={accounts,scheduled,actuals,today:'2026-12-17'}
 const ids=ledgerBudgetedIds({...opts,from:'2026-11-01'})
 assert.deepEqual([...ids].sort(),['old','pay','posted'])
 for(const month of ['2026-11','2026-12']){
   for(const t of dashboardMonthOutlook({...opts,month}).posted) assert.equal(ids.has(t.id),t.budgeted)
 }
 const pending=row('pending','2026-11-22',300,'Utility',true)
 assert.ok(ledgerBudgetedIds({...opts,actuals:[pending],from:'2026-11-01',today:'2026-11-22'}).has('pending'))
})


test('December operating cash includes matched mortgage funding and income transfers once', () => {
 const operating={...accounts[0],mask:'2200'}
 const projects={...operating,id:'projects',plaidAccountId:'projects-bank',mask:'4607'}
 const mortgage={...plans[1],id:'mortgage',name:'Mortgage',amount:11355.71,start:'2026-12-18'}
 const payroll={...plans[0],name:'LJ Genesco Payroll',amount:684.03,start:'2026-12-19'}
 const debit={...row('funding','2026-12-19',11355.71,'Pending: Telephone / OLB Transfer Debit OLB Transfer from *200 to *607Mortgage',true),category:'TRANSFER_OUT'}
 const credit={...debit,id:'credit',accountId:'projects-bank',amount:-11355.71,category:'TRANSFER_IN'}
 const income={...row('contribution','2026-12-19',-684.03,'OLB Transfer Credit OLB Transfer from *248 to *200LJ Genesco Income'),category:'TRANSFER_IN'}
 const options={accounts:[operating],scheduled:[mortgage,payroll],actuals:[debit,credit,income],today:'2026-12-19',month:'2026-12'}
 const dashboard=dashboardMonthOutlook(options)
 assert.equal(dashboard.outlook.expense,11355.71)
 assert.equal(dashboard.outlook.income,684.03)
 assert.equal(dashboard.overdue.length,0)
 assert.deepEqual(dashboard.expected.map(r=>[r.status,r.budgeted]),[['Pending · funding transfer',true]])
 assert.equal(outlookSeries(dashboard,options.today).at(-1).outlook,dashboard.outlook.net)
 assert.equal(ledgerBudgetedIds({...options,from:'2026-12-01'}).has(debit.id),true)

 const posted={...debit,id:'posted',pending:false,pendingTransactionId:debit.id}
 const cleared=dashboardMonthOutlook({...options,actuals:[debit,posted,credit,income]})
 assert.equal(cleared.actual.expense,11355.71)
 assert.equal(cleared.remaining.expense,0)

 for (const actuals of [[debit,credit,income],[debit,income]]) {
   const all=dashboardMonthOutlook({...options,accounts:[operating,projects],actuals})
   assert.equal(all.outlook.expense,0)
   assert.equal(all.overdue[0].name,'Mortgage')
 }
 for (const change of [{amount:11354.71},{name:'OLB Transfer from *200 to *607Savings'},{date:'2026-12-15'}]) {
   const unmatched=dashboardMonthOutlook({...options,actuals:[{...debit,...change}]})
   assert.equal(unmatched.outlook.expense,0)
   assert.ok(unmatched.overdue.some(r=>r.name==='Mortgage'))
 }
})
test('month plan lists every December income and expense independently of bank coverage',()=>{
 const scheduled=[
   {...plans[0],start:'2026-12-01'},
   {...plans[1],name:'Credit Card Payment',start:'2026-12-02'},
   {...plans[1],id:'later',start:'2026-12-31'},
   {...plans[1],id:'outside',start:'2027-01-01'},
   {...plans[1],id:'internal',type:'transfer',start:'2026-12-12'}
 ]
 const options={accounts,scheduled,today:'2026-12-19',month:'2026-12'}
 const m=dashboardMonthOutlook(options)
 assert.equal(m.original.income,2000)
 assert.equal(m.original.expense,600)
 assert.deepEqual(m.planRows.map(r=>r.date),['2026-12-01','2026-12-02','2026-12-31'])
 assert.equal(m.outlook.income,0)
 assert.equal(m.outlook.expense,300)
})
