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
