import test from 'node:test'
import assert from 'node:assert/strict'
import {applyTransactionRules,hasMatchingCategoryRule} from './transactionRules.js'

test('select rule matches requires a current category-producing match',()=>{
  const row={id:'1',name:'Utility',category:'Uncategorized'}
  const rule={conditions:{merchantName:{on:true,match:'exactly',value:'Utility'}},actions:{updateCategory:{on:true,value:'Utilities'}}}
  const apply=(input,rules)=>applyTransactionRules(input,rules,[],[])
  const matched=apply(row,[rule])
  assert.equal(hasMatchingCategoryRule(matched),true)
  for(const other of [row,apply({...row,name:'Other',category:'Utilities'},[rule]),apply(matched,[]),
    apply(row,[{...rule,actions:{assignVendor:{on:true,value:'vendor'}}}]),apply({...row,pending:true},[rule]),
    {...matched,category:'Housing'},{...matched,category:'Uncategorized'}]){
    assert.equal(hasMatchingCategoryRule(other),false)
  }
})
