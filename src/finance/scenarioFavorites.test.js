import test from 'node:test'
import assert from 'node:assert/strict'
import {setScenarioFavorite,visibleScenarioChoices} from './scenarioFavorites.js'
import {applyRecordOperation} from '../../netlify/lib/assistant-action-executor.mjs'
import {normalizeActionProposal} from '../../netlify/lib/assistant-action-contract.mjs'
import {createStudio} from './scenarioStudioModel.js'

const model={scenarios:[{id:'original',title:'Income scenario',favorite:false,incomes:[{id:'salary',monthlyNet:5000}]}],studioPlans:[{id:'studio-one',version:7,assumptions:{title:'Saved plan',favorite:false,incomes:[{id:'net',monthlyNet:6000}]},baseline:{favorite:false,openingCash:24000}}]}
test('checking and unchecking update the same studio or income scenario without creating a copy or altering financial assumptions',()=>{
 for(const id of ['original','studio-one']){
  const before=structuredClone(model)
  const favorite=setScenarioFavorite(model,id,true)
  assert.deepEqual(model,before)
  assert.equal(favorite.studioPlans.length,1);assert.equal(favorite.scenarios.length,1)
  assert.equal(id==='original'?favorite.scenarios[0].favorite:favorite.studioPlans[0].assumptions.favorite,true)
  assert.deepEqual(setScenarioFavorite(favorite,id,false),model)
  assert.deepEqual(favorite.studioPlans[0].baseline,model.studioPlans[0].baseline)
 }
})
test('Favorites only strictly excludes unchecked scenarios and supports an empty list',()=>{
 assert.equal(createStudio({title:'Original',favorite:true,incomes:[]},0,[],'2026-12-03').favorite,true)
 const choices=[{id:'favorite',favorite:true},{id:'other',favorite:false},{id:'unset'},{id:'invalid',favorite:'true'}]
 assert.deepEqual(visibleScenarioChoices(choices,true).map(x=>x.id),['favorite'])
 assert.deepEqual(visibleScenarioChoices(choices,false),choices)
 assert.deepEqual(visibleScenarioChoices([{id:'unchecked',favorite:false}],true),[])
})
test('favorite-only actions retain the selected saved studio ID and preserve the rest of the saved model',()=>{
 const proposal=normalizeActionProposal({operations:[{type:'forecast.update',targetId:'studio-one',payload:{favorite:true}}]},{member:'Larry',role:'admin'})
 const result=applyRecordOperation(model,proposal.operations[0])
 assert.deepEqual(result.before,model)
 assert.deepEqual(result.after,setScenarioFavorite(model,'studio-one',true))
 assert.throws(()=>setScenarioFavorite(model,'missing',true),/no longer exists/)
 assert.throws(()=>setScenarioFavorite(model,'original','yes'),/whether/)
})
