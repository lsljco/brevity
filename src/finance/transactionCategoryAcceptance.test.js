import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeActionProposal} from '../../netlify/lib/assistant-action-contract.mjs'
import {applyRecordOperation} from '../../netlify/lib/assistant-action-executor.mjs'

const accept = (categories, extra={}) => normalizeActionProposal({operations:[{
  type:'transaction.bulk.update',
  payload:{transactionIds:['payroll','loan'],acceptedCategories:categories,sourceVersion:7,...extra}
}]},{member:'Larry',role:'admin'}).operations[0]

test('accepting a mixed selection preserves each category, budget assignment, and vendor',()=>{
  const before={payroll:{vendorId:'existing'},loan:{budgetLineId:'payment'},other:{category:'Fuel'}}
  const op=accept(['Payroll','Loan payment'])
  const {after}=applyRecordOperation(before,op)
  assert.deepEqual(after.payroll,{id:'payroll',vendorId:'existing',category:'Payroll',_acceptedCategory:'Payroll'})
  assert.deepEqual(after.loan,{id:'loan',budgetLineId:'payment',category:'Loan payment',_acceptedCategory:'Loan payment'})
  assert.deepEqual(after.other,before.other)
  assert.deepEqual(applyRecordOperation(after,op).after,after)
})

test('acceptance requires a category for each selected row and excludes unclassified rows',()=>{
  for(const categories of [['Payroll'],['Payroll',''],['Payroll',' Uncategorized ']])assert.throws(()=>accept(categories))
  assert.throws(()=>accept(['Payroll','Loan'],{category:'Fuel'}))
})
