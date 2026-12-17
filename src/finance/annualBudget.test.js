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
