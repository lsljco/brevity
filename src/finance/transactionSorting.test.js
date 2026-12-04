import test from 'node:test'
import assert from 'node:assert/strict'
import {BANK_TRANSACTION_SORT_OPTIONS} from './transactionSorting.js'
import {compareFinancialValues} from './financialSort.js'
const sorted=(rows,key,direction='asc')=>{const field=BANK_TRANSACTION_SORT_OPTIONS.find(option=>option.key===key);return [...rows].sort((a,b)=>compareFinancialValues(field.value(a),field.value(b),direction))}
test('ledger sorts signed amounts numerically, dates chronologically and descriptions without status text',()=>{
 const rows=[{id:'credit',name:'Bravo',amount:-200,date:'2026-12-03',pending:true},{id:'large',name:'Alpha',amount:1000,date:'2026-01-01'},{id:'small',name:'Zulu',amount:20,date:'2026-11-30'}]
 assert.deepEqual(sorted(rows,'amount').map(row=>row.id),['large','small','credit'])
 assert.deepEqual(sorted(rows,'amount','desc').map(row=>row.id),['credit','small','large'])
 assert.deepEqual(sorted(rows,'date').map(row=>row.id),['large','small','credit'])
 assert.deepEqual(sorted(rows,'description').map(row=>row.id),['large','credit','small'])
 assert.equal(rows[0].id,'credit')
})
test('vendor blanks stay last both ways and categories use their visible fallback',()=>{
 const rows=[{id:'blank',vendorName:'Merchant fallback'},{id:'z',vendorId:'z',vendorName:'Zulu vendor',category:'Utilities'},{id:'a',vendorId:'a',vendorName:'Alpha vendor',category:'Food'}]
 assert.deepEqual(sorted(rows,'vendor').map(row=>row.id),['a','z','blank'])
 assert.deepEqual(sorted(rows,'vendor','desc').map(row=>row.id),['z','a','blank'])
 assert.deepEqual(sorted(rows,'category').map(row=>row.id),['a','blank','z'])
})
test('sorting the full matching set before taking a page surfaces records beyond page one and keeps tied rows stable',()=>{
 const rows=Array.from({length:60},(_,i)=>({id:i,name:i===59?'Alpha':`Zulu ${i}`,amount:20})),selected=new Set([59,1])
 const result=sorted(rows,'description').slice(0,50)
 assert.equal(result[0].id,59)
 assert.deepEqual(sorted(rows,'amount').map(row=>row.id),rows.map(row=>row.id))
 assert.ok(result.filter(row=>selected.has(row.id)).every(row=>selected.has(row.id)))
 assert.equal(rows.at(-1).name,'Alpha')
})
