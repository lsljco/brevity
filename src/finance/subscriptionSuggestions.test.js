import test from 'node:test'
import assert from 'node:assert/strict'
import {buildRuleSuggestions,suggestionOperations} from './ruleSuggestions.js'
import {matchesRuleCriteria,normalizeRuleCriteria} from './ruleCriteria.js'

const purchase=(id,merchant,statement)=>({id,name:merchant,merchant_name:merchant,originalStatement:statement,amount:3.99,category:'ENTERTAINMENT',accountId:'bank'})
const apple=purchase('a','Apple','APPLE.COM/BILL CUPERTINO CA')
const cnn=purchase('c','Cnn','CNN Digital')
const report=(transactions,directory)=>buildRuleSuggestions({transactions,directory,establishedCategories:['ENTERTAINMENT','Subscriptions'],accounts:[{id:'a1',plaidAccountId:'bank'}]})

test('digital billing rows group punctuation variants and leave unrelated Apple purchases outside the rule',()=>{
 const other=purchase('b','Apple','APPLE COM BILL CUPERTINO CA')
 const rows=report([apple,other,cnn]).suggestions
 assert.deepEqual(rows.map(r=>[r.vendorName,r.category,r.transactions.length]),[['Apple','Subscriptions',2],['CNN','Subscriptions',1]])
 const criteria=normalizeRuleCriteria(rows[0].criteria)
 assert.equal(matchesRuleCriteria(other,criteria,[],[]),true)
 assert.equal(matchesRuleCriteria(purchase('shop','Apple','Apple Store hardware'),criteria,[],[]),false)
 assert.equal(matchesRuleCriteria({...apple,amount:-3.99},criteria,[],[]),false)
})
test('reuse saved vendors, propose named merchants independently of bank category, and explain bank evidence',()=>{
 const other=purchase('z','Local Theater','Tickets')
 const rows=report([cnn,other],{vendors:[{id:'cnn',name:'CNN'}],links:{}}).suggestions
 assert.equal(rows[0].vendorId,'cnn')
 assert.equal(rows[1].vendorName,'Local Theater')
 assert.match(rows[1].reason,/bank category/)
 const ops=suggestionOperations(rows,'2026-12-08',()=> 'new-id')
 assert.deepEqual(ops.filter(op=>op.type==='vendor.create').map(op=>op.payload.name),['Local Theater'])
})
