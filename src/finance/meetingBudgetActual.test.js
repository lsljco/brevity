import test from 'node:test'
import assert from 'node:assert/strict'
import {meetingBudgetActual,budgetActualMatches} from './meetingBudgetActual.js'
test('thresholds are strictly greater and missing targets remain unknown',()=>{
 const row={direction:'expense',budget:100,posted:75}
 assert.equal(budgetActualMatches(row,'expense','75',75),false)
 assert.equal(budgetActualMatches(row,'expense','50',50),true)
 assert.equal(budgetActualMatches({...row,posted:110},'expense','custom',110),false)
 assert.equal(budgetActualMatches(row,'income','all'),false)
 assert.equal(budgetActualMatches({...row,budget:0},'expense','over'),true)
 assert.equal(budgetActualMatches({...row,budget:null},'expense','over'),false)
 assert.equal(budgetActualMatches({...row,budget:null},'all','missing'),true)
})
test('month actuals retain unclassified expenses, recognize income, exclude pending and transfers',()=>{
 const model=meetingBudgetActual({accounts:[{id:'a',plaidAccountId:'bank',name:'Operating'}],scheduled:[],budget:{},actuals:[
 {id:'1',accountId:'bank',date:'2026-11-02',amount:40,name:'Unknown merchant',category:'Uncategorized'},
 {id:'2',accountId:'bank',date:'2026-11-03',amount:-1000,name:'Payroll',category:'Income'},
 {id:'3',accountId:'bank',date:'2026-11-04',amount:90,name:'Pending',pending:true},
 {id:'4',accountId:'bank',date:'2026-10-31',amount:70,name:'Old'},
 {id:'5',accountId:'bank',date:'2026-11-05',amount:200,type:'transfer',name:'Transfer'},
 ]},'2026-11','2026-11-14')
 assert.equal(model.unclassified.length,1)
 assert.equal(model.rows.find(r=>r.direction==='income').posted,1000)
 assert.equal(model.rows.find(r=>r.category==='Uncategorized').posted,40)
 assert.equal(model.transactions.length,2)
})
test('category limits replace line targets within each account and consolidate once',()=>{
 const data={accounts:[{id:'a',plaidAccountId:'bank'}],transactionFreshnessStatus:'fresh',budget:{categoryLimits:{food:{accountId:'a',month:'2026-11',category:'Food',amount:300}}},actuals:[],scheduled:[]}
 const model=meetingBudgetActual(data,'2026-11','2026-11-14')
 assert.equal(model.rows.length,1);assert.equal(model.rows[0].budget,300);assert.equal(model.rows[0].posted,0)
})

test('forecast occurrences fund the full month across accounts even after posting',()=>{
 const accounts=[{id:'a',plaidAccountId:'one'},{id:'b',plaidAccountId:'two'}]
 const scheduled=[
  {id:'loan',acct:'a',type:'expense',cat:'Loan',name:'Loan',start:'2026-12-03',freq:'once',amount:904.03},
  {id:'pay',acct:'a',type:'income',name:'Payroll',start:'2026-12-04',freq:'weekly',amount:721.90},
 ]
 const actuals=[
  {id:'p',accountId:'one',name:'Payroll',category:'Income',date:'2026-12-04',amount:-721.90},
  {id:'l',accountId:'one',name:'Loan',category:'Loan',date:'2026-12-03',amount:904.03},
  {id:'x',accountId:'two',name:'Loan',category:'Loan',date:'2026-12-07',amount:12},
 ]
 const model=meetingBudgetActual({accounts,scheduled,actuals},'2026-12','2026-12-08')
 const income=model.rows.find(r=>r.direction==='income'),loan=model.rows.find(r=>r.category==='Loan')
 assert.equal(income.budget,2887.60)
 assert.equal(income.posted,721.90)
 assert.equal(loan.budget,904.03)
 assert.equal(loan.posted,916.03)
})

test('cash forecast matches use the accounting category for both sides of the comparison',()=>{
 const actual={id:'bill',accountId:'bank',name:'Prosper',date:'2026-12-03',amount:904.03,category:'Prosper Loan Payment'}
 const plan={id:'plan',acct:'a',type:'expense',cat:'Debt',name:'Prosper',start:actual.date,freq:'once',amount:904.03}
 const account={id:'a',plaidAccountId:'bank',type:'checking',plaidType:'depository',plaidSubtype:'checking'}
 const model=meetingBudgetActual({accounts:[account],scheduled:[plan],actuals:[actual]},'2026-12','2026-12-08')
 const loan=model.rows.find(row=>row.category==='Prosper Loan Payment')
 assert.equal(loan.budget,904.03)
 assert.equal(loan.posted,904.03)
 assert.equal(model.transactions[0].reportCategory,loan.category)
 assert.equal(plan.cat,'Debt')
})

test('unique same-day service debit follows the dashboard without rewriting source activity',()=>{
 const accounts=[{id:'a',type:'checking',plaidType:'depository',plaidSubtype:'checking',plaidAccountId:'bank'}]
 const scheduled=[{id:'home',type:'expense',acct:'a',name:"Homeowner's Insurance",cat:'Housing',amount:3219.68,freq:'once',start:'2026-12-14'}]
 const debit={id:'bill',accountId:'bank',name:'Travelers Insurance',date:'2026-12-14',amount:3219.68,category:'Uncategorized'}
 const compare=actuals=>meetingBudgetActual({accounts,scheduled,accountingCategories:['Homeowner’s Insurance'],actuals},'2026-12','2026-12-18')
 const result=compare([debit])
 assert.equal(result.rows.find(r=>r.category==='Homeowner’s Insurance').remaining,0)
 assert.equal(result.rows.find(r=>r.category==='Homeowner’s Insurance').posted,3219.68)
 assert.equal(result.unclassified.length,0)
 assert.equal(debit.category,'Uncategorized')
 assert.equal(compare([debit,{...debit,id:'duplicate'}]).unclassified.length,2)
 assert.equal(compare([{...debit,name:'Auto Insurance'}]).unclassified.length,1)
 assert.equal(compare([{...debit,category:'Other'}]).transactions[0].reportCategory,'Other')
})
