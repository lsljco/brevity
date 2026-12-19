import test from 'node:test'
import assert from 'node:assert/strict'
import {cashDayGroups,cashAccountLabel} from './cashDayGroups.js'

const rows=[12.14,3.05,-2,7,-7].map((amount,i)=>({amount,id:i,accountId:i<3?'a':'b'}))
test('five entries remain individual and an outstanding plan triggers grouping on six',()=>{
 assert.equal(cashDayGroups(rows).individual,rows)
 const {groups,individual}=cashDayGroups(rows,1)
 assert.equal(individual.length,0)
 assert.deepEqual(groups.map(g=>[g.accountId,g.credit,g.rows.length,g.cents]),[
   ['a',false,2,1519],['a',true,1,200],['b',false,1,700],['b',true,1,700]
 ])
})
test('pending credits and unlinked rows stay individual and never inflate totals',()=>{
 const pending={id:6,pending:true,accountId:'a',amount:-19}
 const unlinked={id:7,amount:13}
 const {groups,individual}=cashDayGroups([...rows,pending,unlinked])
 assert.deepEqual(individual,[pending,unlinked])
 assert.equal(groups.flatMap(g=>g.rows).length,5)
 assert.equal(groups.find(g=>g.credit&&g.accountId==='a').cents,200)
})
test('compact labels retain the account suffix and full detail',()=>{
 assert.deepEqual(cashAccountLabel({name:'Operating Account',mask:'2200',institution:'Pinnacle'}),{short:'Operating 2200',full:'Pinnacle · Operating Account · 2200'})
})
