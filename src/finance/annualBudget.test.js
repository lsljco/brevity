import test from 'node:test'
import assert from 'node:assert/strict'
import {annualBudget} from './annualBudget.js'

test('annual grid combines member categories, reviewed targets and scheduled occurrences, excluding standalone actuals',()=>{
 const accounts=[{id:'a',plaidAccountId:'one'}]
 const scheduled=[
  {id:'loan',acct:'a',type:'expense',cat:'Loan',name:'Loan',start:'2026-12-03',freq:'once',amount:904.03},
  {id:'pay',acct:'a',type:'income',cat:'LJ - Payroll Income',name:'Payroll',start:'2026-12-04',freq:'weekly',amount:721.90},
  {id:'bonus',acct:'a',type:'income',cat:'LJ - Bonus Income',name:'Bonus',start:'2026-12-04',freq:'once',amount:25.50},
 ]
 const actuals=[{id:'unplanned',accountId:'one',name:'Other',category:'Dining',date:'2026-12-09',amount:10}]
 const budget={categoryLimits:{loan:{accountId:'a',month:'2026-12',category:'Loan',amount:905}}}
 const {sections:[income,expenses],net}=annualBudget({accounts,scheduled,actuals,budget},2026,'2026-12-17')
 assert.equal(income.groups[0].label,'LJ Income')
 assert.equal(income.groups[0].values[11],291310)
 assert.equal(expenses.rows.length,1)
 assert.equal(expenses.values[11],90500)
 assert.equal(net[11],200810)
 assert.equal(net[10],0)
})

test('annual and monthly budgets use specific Accounting names even without a categorized bank charge',async()=>{
 const {meetingBudgetActual}=await import('./meetingBudgetActual.js')
 const data={accounts:[{id:'a',plaidAccountId:'bank'}],accountingCategories:['Insurance','Homeowner’s Insurance','Natural Gas'],
 scheduled:[
 {id:'home',name:"Homeowner's Insurance",type:'expense',acct:'a',cat:'Housing',start:'2026-12-14',freq:'once',amount:3219.68},
 {id:'gas',name:'Utility Natural Gas',type:'expense',acct:'a',cat:'Utilities',start:'2026-12-07',freq:'monthly',amount:168.93}
 ]}
 const annual=annualBudget(data,2026,'2026-12-18').sections[1]
 const month=meetingBudgetActual(data,'2026-12','2026-12-18')
 const home=annual.rows.find(r=>r.label==='Homeowner’s Insurance')
 assert.equal(home.values[11],321968)
 assert.equal(home.items[11][0].name,data.scheduled[0].name)
 assert.equal(home.items[0],null)
 assert.equal(annual.values[11],338861)
 assert.equal(month.rows.find(r=>r.category===home.label).budget,3219.68)
 assert.equal(annualBudget(data,2027,'2026-12-18').sections[1].values[3],16893)
})

test('member payroll selects only an unambiguous Accounting income category',()=>{
 const data={accounts:[{id:'a'}],accountingCategories:['AB - Old Castle Income','CD - Old Castle Income','Income'],
 scheduled:[{id:'pay',name:'AB CRH Oldcastle Income',type:'income',acct:'a',cat:'Income',start:'2026-12-04',freq:'weekly',amount:500}]}
 const row=annualBudget(data,2026,'2026-12-18').sections[0].rows[0]
 assert.equal(row.label,'AB - Old Castle Income')
 assert.equal(row.values[11],200000)
 assert.equal(row.items[11][0].count,4)
})

test('a December amount can explain each occurrence, reviewed target and matching bank transaction',async()=>{
 const {budgetTransactionBreakdown}=await import('./budgetTransactionBreakdown.js')
 const accounts=[{id:'operating',name:'Operating',plaidAccountId:'bank-a'},{id:'b',name:'Projects',plaidAccountId:'bank-b'}]
 const scheduled=[{
  id:'service',acct:'operating',name:'Waste pickup',cat:'Waste pickup',
  type:'expense',start:'2026-12-06',freq:'weekly',amount:100
 }]
 const charge=(id,date,amount,extra={})=>({id,date,amount,accountId:'bank-a',name:'Waste pickup',category:'Waste pickup',...extra})
 const posted=charge('posted','2026-12-06',100)
 const data={
  accounts,scheduled,accountingCategories:['Waste pickup'],transactionFreshnessStatus:'fresh',
  actuals:[posted,posted,charge('pending','2026-12-13',100,{pending:true}),charge('jan','2027-01-06',100),
   charge('other','2026-12-08',60,{accountId:'bank-b',category:'Electric',name:'Power company'}),
   charge('pay','2026-12-11',-250,{category:'Income',name:'Payroll'})],
  budget:{categoryLimits:{pickup:{accountId:'operating',month:'2026-12',category:'Waste pickup',amount:450}}},
 }
 const year=annualBudget(data,2026,'2026-12-20'),model=year.periods[11]
 const row=model.rows.find(r=>r.category==='Waste pickup'&&r.direction==='expense')
 const drilldown=budgetTransactionBreakdown({label:'Waste pickup',amount:row.budget-row.posted,metric:'Balance',accounts,selections:[{model,rows:[row]}]})
 const [planned,bank,targets]=drilldown.sections
 assert.equal(drilldown.amount,350)
 assert.deepEqual(planned.rows.map(p=>[p.date,p.amount]),[['2026-12-06',100],['2026-12-13',100],['2026-12-20',100],['2026-12-27',100]])
 assert.deepEqual(bank.rows.map(t=>[t.id,t.meta,t.amount]),[['posted','2026-12-06 · Operating',100]])
 assert.equal(targets.rows[0].amount,450)
 assert.equal(year.sections[1].rows.find(r=>r.label==='Waste pickup').values[11],45000)
})

test('budget plan category rows aggregate distinct payroll records and across selected accounts, preserving edit identity',()=>{
 const data={accounts:[{id:'a',plaidAccountId:'bank-a'},{id:'b',plaidAccountId:'bank-b'}],accountingCategories:['JS - Kumho Tires Income','Groceries'],scheduled:[
  {id:'pay-a',name:'JS - Kumho Tires Income',type:'income',acct:'a',cat:'Income',start:'2027-01-01',freq:'weekly',amount:960.93},
  {id:'pay-b',name:'JS - Kumho Tires Income',type:'income',acct:'b',cat:'Income',start:'2027-01-15',freq:'once',amount:100},
  {id:'groceries-a',name:'Groceries',type:'expense',acct:'a',cat:'Groceries',start:'2027-01-01',freq:'weekly',amount:300},
  {id:'groceries-b',name:'Groceries',type:'expense',acct:'b',cat:'Groceries',start:'2027-01-01',freq:'weekly',amount:50},
 ],actuals:[],budget:{categoryLimits:{limit:{accountId:'b',month:'2027-01',category:'Groceries',amount:200,forecastAllocation:200}}}}
 const {sections:[income,expense],net}=annualBudget(data,2027,'2026-12-20')
 assert.equal(income.rows.length,1)
 assert.equal(income.rows[0].label,'JS - Kumho Tires Income')
 assert.equal(income.rows[0].values[0],490465)
 assert.equal(income.rows[0].values[1],384372)
 assert.deepEqual(income.rows[0].items[0].map(i=>i.sourceLine.id).sort(),['a:pay-a','b:pay-b'])
 assert.equal(expense.rows.length,1)
 assert.equal(expense.rows[0].values[0],170000)
 assert.equal(expense.rows[0].values[1],140000)
 assert.equal(expense.rows[0].items[0].find(i=>i.categoryLimit).categoryLimit.accountId,'b')
 assert.equal(net[0],320465)
})
