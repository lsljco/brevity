import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeActionProposal} from '../../netlify/lib/assistant-action-contract.mjs'
import {applyRecordOperation} from '../../netlify/lib/assistant-action-executor.mjs'
import {applyTransactionRules} from './transactionRules.js'
const action=priority=>normalizeActionProposal({operations:[{type:'transaction.rule.reorder',description:'Review rule priority',payload:{priority}}]},{member:'Larry',role:'admin'}).operations[0]
const rules=['Fuel','Other'].map(id=>({id,conditions:{merchantName:{on:true,value:'BP'}},actions:{updateCategory:{on:true,value:id}}}))
test('first priority wins without editing the stored criteria',()=>{
 const operation=action(['Fuel','Other'])
 const next=applyRecordOperation(rules,operation).after
 assert.deepEqual(next,[rules[1],rules[0]])
 assert.equal(applyTransactionRules({name:'BP',amount:45},next).category,'Fuel')
 assert.equal(applyTransactionRules({name:'BP',amount:45},rules).category,'Other')
})
test('priority changes reject duplicates, missing and unknown rules',()=>{
 assert.throws(()=>action(['Fuel','Fuel']))
 assert.throws(()=>applyRecordOperation(rules,action(['Fuel','Unknown'])))
 assert.throws(()=>applyRecordOperation([...rules,{id:'Third'}],action(['Fuel','Other'])))
})
