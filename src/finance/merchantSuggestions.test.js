import test from 'node:test'
import assert from 'node:assert/strict'
import {buildRuleSuggestions,suggestionOperations} from './ruleSuggestions.js'
import {normalizeActionProposal,defaultActionPermissions} from '../../netlify/lib/assistant-action-contract.mjs'
import {prepareRecordOperations} from '../../netlify/lib/assistant-action-executor.mjs'
import {applyTransactionRules} from './transactionRules.js'
const tx=(id,name,pending=false)=>({id,name,pending,amount:40,date:'2026-12-07',accountId:'bank'})
const five=tx('1','Five Guys',true),life=tx('2','Protective Life')
const report=extra=>buildRuleSuggestions({transactions:[five,life,{...life,id:'3',date:'2024-02-01'}],establishedCategories:['Food & Dining','Life Insurance'],...extra})
test('approval creates vendors and reusable category rules from pending and posted matches',async()=>{
 const rows=report().suggestions
 assert.deepEqual(rows.map(r=>[r.category,r.vendorName,r.transactions.length]),[['Food & Dining','Five Guys',1],['Life Insurance','Protective Life',2]])
 const proposal=normalizeActionProposal({operations:suggestionOperations(rows,'2026-12-08')},{member:'Larry',role:'admin'})
 proposal.expectedVersions={'vendors:household':0,'shared:lslj_tx_rules_v1':0}
 const plan=await prepareRecordOperations({proposal,session:{member:'Larry',role:'admin'},permissions:defaultActionPermissions('admin'),resources:{read:async resource=>({version:0,value:resource==='vendors:household'?{vendors:[],links:{}}:[]})}})
 const vendors=plan.prepared.find(p=>p.resource==='vendors:household').after.vendors
 const rules=plan.prepared.find(p=>p.resource==='shared:lslj_tx_rules_v1').after
 assert.equal(vendors.length,2)
 for(const row of rows){
   const posted=applyTransactionRules({...row.transactions[0],pending:false,date:'2023-01-01'},rules)
   assert.equal(posted.category,row.category)
   assert.equal(posted._ruleVendorId,vendors.find(v=>v.name===row.vendorName).id)
 }
 assert.equal(report({rules,directory:{vendors,links:{}}}).suggestions.length,0)
})
test('matches vendor aliases and uses previously reviewed merchant categories',()=>{
 const directory={vendors:[{id:'v',name:'Protective Life Insurance',aliases:['Protective Life']}],links:{}}
 assert.equal(report({directory}).suggestions[1].vendorId,'v')
 const suggestions=report({transactions:[tx('old','Local Cafe'),tx('new','Local Cafe')],overrides:{old:{category:'Food & Dining'}}}).suggestions
 assert.equal(suggestions[0].category,'Food & Dining')
 assert.equal(report({establishedCategories:[]}).suggestions.length,0)
})
