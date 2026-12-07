import test from 'node:test'
import assert from 'node:assert/strict'
import {categoryTransactions,categoryRenameImpact} from './categoryCatalog.js'

test('category drilldown lists the same records as deletion across all dates and accounts',()=>{
 const sources={catalog:[{id:'d',name:'Dining',aliases:['Old Dining']}],
   actuals:[{id:'1',category:'Old Dining',date:'2020-01-01'},{id:'2',pending:true,category:'Other',splits:[{cat:'Dining'},{cat:'Dining'}]},{id:'1',category:'Old Dining',date:'2020-01-01'},{id:'3',category:'Gas',cat:'Dining'},{id:'4',_deleted:true,category:'Dining'}],
   scheduled:[{id:'s',cat:'Other',splits:[{category:'Dining'}]}]}
 const rows=categoryTransactions('dining',sources)
 assert.deepEqual(rows.actuals.map(row=>row.id),['1','2'])
 assert.deepEqual(rows.scheduled.map(row=>row.id),['s'])
 assert.deepEqual(categoryRenameImpact('dining',sources),{actuals:2,scheduled:1,rules:0,budgets:0})
 assert.equal(categoryTransactions('Uncategorized',{actuals:[{id:'missing'}]}).actuals.length,1)
})
