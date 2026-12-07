import test from 'node:test'
import assert from 'node:assert/strict'
import {categoryId,categoryRows,labelRuleCategories,labelTransactionCategory} from './categoryCatalog.js'
import {normalizeActionProposal} from '../../netlify/lib/assistant-action-contract.mjs'
import {applyRecordOperation} from '../../netlify/lib/assistant-action-executor.mjs'

const source='FOOD & DRINK', destination='Food & Dining'
const row=name=>({id:categoryId(name),name,enabled:true,aliases:[]})
const operation=name=>normalizeActionProposal({operations:[{type:'finance.category.save',targetId:categoryId(source),payload:{category:source,name,replaceCategory:true}}]},{member:'Larry',role:'admin'}).operations[0]

for(const exists of [true,false])test('replace a category with '+(exists?'an existing':'a new')+' destination',()=>{
  const original={categoryCatalog:[{...row(source),aliases:['Dining Old']},...(exists?[{...row(destination),description:'Keep me'}]:[])],transactions:[{id:'scheduled',cat:source,amount:45,splits:[{cat:'Dining Old',amount:15}]}]}
  const {after}=applyRecordOperation(original,operation(destination))
  const catalog=after.categoryCatalog
  assert.equal(catalog.length,1)
  assert.equal(catalog[0].id,categoryId(destination))
  if(exists)assert.equal(catalog[0].description,'Keep me')
  assert.deepEqual(after.transactions[0],{id:'scheduled',cat:destination,amount:45,splits:[{cat:destination,amount:15}]})
  const bank={id:'bank',category:'Food & Drink',amount:75,_acceptedCategory:source}
  assert.deepEqual(labelTransactionCategory(bank,catalog),{...bank,category:destination,_acceptedCategory:destination})
  assert.equal(labelRuleCategories({actions:{updateCategory:{on:true,value:'Dining Old'}}},catalog).actions.updateCategory.value,destination)
  assert.deepEqual(categoryRows([source,'Dining Old',destination],catalog).map(r=>r.name),[destination])
  assert.equal(original.transactions[0].cat,source)
})
test('replacement rejects the source, its aliases, inactive destinations and reserved categories',()=>{
 const data={categoryCatalog:[{...row(source),aliases:['Old']},{...row(destination),enabled:false}]}
 for(const name of [source,'Old',destination,'Transfer'])assert.throws(()=>applyRecordOperation(data,operation(name)))
})
