import {test,expect} from '@playwright/test'
import {mockBackend} from './home-fixtures.mjs'
import {createStudio} from '../src/finance/scenarioStudioModel.js'
import {normalizeActionProposal} from '../netlify/lib/assistant-action-contract.mjs'
import {applyRecordOperation} from '../netlify/lib/assistant-action-executor.mjs'
async function navigate(page){
 const nav=page.getByRole('complementary',{name:'Primary navigation'}),menu=page.getByRole('button',{name:'Menu',exact:true})
 if(page.viewportSize().width<=760&&await menu.getAttribute('aria-expanded')!=='true')await menu.click()
 await nav.getByRole('button',{name:'Finance',exact:true}).click();await nav.getByRole('button',{name:'Scenario Modeling',exact:true}).click()
 const collapse=page.getByRole('button',{name:'Collapse navigation',exact:true});if(await collapse.isVisible())await collapse.click()
 return page.getByRole('region',{name:'Scenario Studio',exact:true})
}
async function setup(page){
 await mockBackend(page)
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date())
 const one=createStudio({title:'First scenario',incomes:[]},2000,[],date);one.openingCash=24000
 const two={...structuredClone(one),title:'Second scenario',favorite:true}
 let model={scenarios:[{id:'original',title:'Original scenario',favorite:false,incomes:[]}],studioPlans:[{id:'studio-one',assumptions:one,baseline:structuredClone(one)},{id:'studio-two',assumptions:two,baseline:structuredClone(two)}]},version=1,proposal
 const prepared=[],executed=[]
 await page.route('**/.netlify/functions/household-state*',r=>r.fulfill({json:{records:{brevity_finance_scenarios_v1:{value:JSON.stringify(model),version,updatedAt:new Date().toISOString()}},serverTime:new Date().toISOString()}}))
 await page.route('**/.netlify/functions/brevity-assistant-actions*',r=>{
  const action=new URL(r.request().url()).searchParams.get('action')
  if(action==='prepare-direct'){const b=r.request().postDataJSON();prepared.push(b);proposal=normalizeActionProposal({summary:b.summary,operations:b.operations||[b.operation]},{member:'Larry',role:'admin'});return r.fulfill({json:{proposal}})}
  if(action==='execute'){executed.push(r.request().postDataJSON());for(const op of proposal.operations)model=applyRecordOperation(model,op).after;version++;return r.fulfill({json:{proposal:{...proposal,state:'completed'},audit:{id:'favorite-audit',operations:proposal.operations,undoAvailable:true}}})}
  return r.fulfill({json:{member:'Larry',role:'admin',history:[],permissions:{Larry:{finance:true}}}})
 })
 await page.goto('/');await expect(page.locator('.home-dashboard')).toBeVisible()
 return {studio:await navigate(page),prepared,executed,model:()=>model}
}
async function approve(page){const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'});await review.getByRole('button',{name:'Apply approved changes',exact:true}).click();await expect(review).not.toBeVisible()}
test('Favorites only excludes unchecked scenarios, handles removing the last favorite and persists favorite changes after reload',async({page})=>{
 const state=await setup(page);let studio=state.studio
 await studio.getByLabel('Select scenario',{exact:true}).selectOption('studio-one')
 await studio.getByLabel('Favorites only',{exact:true}).check()
 await expect(studio.getByLabel('Select scenario',{exact:true})).toHaveValue('studio-two')
 await expect(studio.getByLabel('Select scenario',{exact:true}).locator('option')).toHaveCount(1)
 await studio.getByLabel('Favorite this scenario',{exact:true}).click()
 await page.getByRole('dialog',{name:'Review proposed Brevity changes'}).getByRole('button',{name:'Cancel',exact:true}).click()
 await expect(studio.getByLabel('Favorite this scenario',{exact:true})).toBeChecked();expect(state.executed).toHaveLength(0)
 await studio.getByLabel('Favorite this scenario',{exact:true}).click();await approve(page)
 await expect(studio).toContainText('No favorite scenarios yet')
 await expect(studio.getByLabel('Select scenario',{exact:true})).toHaveCount(0)
 await studio.getByRole('button',{name:'Show all scenarios',exact:true}).click()
 await expect(studio.getByLabel('Favorite this scenario',{exact:true})).not.toBeChecked()
 await studio.getByLabel('Select scenario',{exact:true}).selectOption('original')
 await studio.getByLabel('Favorite this scenario',{exact:true}).click();await approve(page)
 await studio.getByLabel('Favorites only',{exact:true}).check()
 await expect(studio.getByLabel('Select scenario',{exact:true}).locator('option')).toHaveCount(1)
 await expect(studio.getByLabel('Select scenario',{exact:true})).toHaveValue('original')
 expect(state.model().scenarios[0].favorite).toBe(true);expect(state.model().studioPlans).toHaveLength(2)
 await page.reload();studio=await navigate(page)
 await studio.getByLabel('Favorites only',{exact:true}).check()
 await expect(studio.getByLabel('Select scenario',{exact:true})).toHaveValue('original')
 await expect(studio.getByLabel('Favorite this scenario',{exact:true})).toBeChecked()
})
test('favorite-only review preserves unsaved financial edits and restores them after filtered selection changes',async({page})=>{
 const state=await setup(page),studio=state.studio
 await studio.getByLabel('Select scenario',{exact:true}).selectOption('studio-one')
 await studio.getByRole('button',{name:'Forecast',exact:true}).click()
 await studio.getByLabel('Opening total cash',{exact:true}).fill('12345')
 await studio.getByLabel('Favorite this scenario',{exact:true}).click();await approve(page)
 await expect(studio.getByLabel('Opening total cash',{exact:true})).toHaveValue('12345')
 expect(state.prepared.at(-1).operation.targetId).toBe('studio-one')
 expect(state.prepared.at(-1).operation.payload).toEqual({favorite:true})
 expect(state.model().studioPlans[0].assumptions.openingCash).toBe(24000)
 await studio.getByLabel('Favorites only',{exact:true}).check()
 await studio.getByLabel('Favorite this scenario',{exact:true}).click();await approve(page)
 await expect(studio.getByLabel('Select scenario',{exact:true})).toHaveValue('studio-two')
 await studio.getByLabel('Favorites only',{exact:true}).uncheck()
 await studio.getByLabel('Select scenario',{exact:true}).selectOption('studio-one')
 await expect(studio.getByLabel('Opening total cash',{exact:true})).toHaveValue('12345')
 await expect(studio.getByLabel('Favorite this scenario',{exact:true})).not.toBeChecked()
})
