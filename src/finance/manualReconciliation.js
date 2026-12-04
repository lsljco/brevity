import { approvedReconciliationMatches, reconciliationEvidence, reconciliationOperation, cents } from './autoReconciliation.js'
import { buildUniquePlaidAccountMap } from './calendarSemantics.js'
import { parseISODate, txOccursOnDate } from './projection.js'

// The user's selection establishes identity. Account, direction, amount and live
// source evidence still have to agree. This changes a plan, never a bank record.
export function manualReconciliationRow({scheduled=[],actuals=[],accounts=[],planId,actualId,occurrenceDate}={}) {
 const plan=scheduled.find(row=>row.id===planId), actual=actuals.find(row=>row.id===actualId)
 const map=buildUniquePlaidAccountMap(accounts)
 if(!plan || !actual || !actual.id || !parseISODate(actual.date) || !parseISODate(occurrenceDate)
   || !txOccursOnDate(plan,parseISODate(occurrenceDate)))throw Error('This projection or bank transaction changed. Refresh and select them again.')
 if(plan.reconciliation)throw Error('This projection already has a saved match. Undo that match before replacing it.')
 if(!['income','expense'].includes(plan.type) || !map[actual.accountId] || map[actual.accountId]!==plan.acct)throw Error('Choose a projection on the same linked bank account.')
 if(!(plan.type==='income'?Number(actual.amount)<0:Number(actual.amount)>0))throw Error('Income must match a credit and an expense must match a debit.')
 if(!Number.isFinite(Number(plan.amount)) || Number(plan.amount)<=0 || cents(plan.amount)!==Math.abs(cents(actual.amount)))throw Error('Choose the same amount. For a partial payment, adjust the projection and keep the unpaid remainder open.')
 if(actual.pending && actuals.some(row=>!row.pending&&row.pendingTransactionId===actual.id))throw Error('This pending transaction has posted. Select the posted transaction instead.')
 if(scheduled.some(row=>row.reconciliation && (approvedReconciliationMatches(row,actual,row.start,map)
   || (row.reconciliation.bankAccountId===actual.accountId && [actual.id,actual.pendingTransactionId].filter(Boolean).includes(row.reconciliation.actualId)))))throw Error('This bank transaction is already linked to another projection.')
 return {id:`${plan.id}:${occurrenceDate}:${actual.id}`,plan,actual,occurrenceDate,amountVariance:0,
  evidence:{...reconciliationEvidence(plan,actual,occurrenceDate),manual:true,pending:Boolean(actual.pending)}}
}
export function manualReconciliationOperation(row){
 return {...reconciliationOperation(row),description:`Match ${row.plan.name} (${row.occurrenceDate}) to ${row.actual.name || 'bank transaction'} on ${row.actual.date}, $${Math.abs(Number(row.actual.amount)).toFixed(2)}. Count the cash movement once. ${row.actual.pending?'This is pending, not a cleared payment. The link follows its posted replacement when the bank supplies that identity.':'This bank transaction has posted.'} Only this occurrence changes. Undo is available in Action History.`}
}
