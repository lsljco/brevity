import {test,expect} from '@playwright/test'
import {mockBackend} from './home-fixtures.mjs'
import {normalizeActionProposal} from '../netlify/lib/assistant-action-contract.mjs'
import {applyRecordOperation} from '../netlify/lib/assistant-action-executor.mjs'
async function setup(page){
 await mockBackend(page)
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date())
 let finance={calendarDataVersion:6,accounts:[{id:'a1',name:'Operating Account',type:'checking',balance:10000,plaidCurrentBalance:10000,plaidAccountId:'bank',plaidType:'depository',plaidSubtype:'checking'}],transactions:[{id:'bill',name:'Household payment',type:'expense',cat:'Other',amount:1000,acct:'a1',freq:'once',start:date}]},version=1,proposal
 const actuals=[{id:'bank-debit',name:'BANK TRANSFER DEBIT',amount:1000,date,pending:true,accountId:'bank',category:'TRANSFER_OUT'}],prepared=[],executed=[]
 await page.route('**/.netlify/functions/household-state*',r=>r.fulfill({json:{records:{lslj_finance_v9:{value:JSON.stringify(finance),version,updatedAt:new Date().toISOString()},plaid_actuals_cache:{value:JSON.stringify(actuals),version:1,updatedAt:new Date().toISOString()}},serverTime:new Date().toISOString()}}))
 await page.route('**/.netlify/functions/plaid-transactions*',r=>r.fulfill({json:{transactions:actuals,errors:[],syncedAt:new Date().toISOString()}}))
 await page.route('**/.netlify/functions/plaid-accounts*',r=>r.fulfill({json:{connected:true,accounts:[],errors:[],syncedAt:new Date().toISOString()}}))
 await page.route('**/.netlify/functions/brevity-assistant-actions*',r=>{
  const action=new URL(r.request().url()).searchParams.get('action')
  if(action==='prepare-direct'){const b=r.request().postDataJSON();prepared.push(b);proposal=normalizeActionProposal({summary:b.summary,operations:b.operations||[b.operation]},{member:'Larry',role:'admin'});return r.fulfill({json:{proposal}})}
  if(action==='execute'){executed.push(r.request().postDataJSON());for(const op of proposal.operations)finance=applyRecordOperation(finance,op,()=>`saved-${version++}`).after;version++;return r.fulfill({json:{proposal:{...proposal,state:'completed'},audit:{id:'manual-match',operations:proposal.operations,undoAvailable:true}}})}
  return r.fulfill({json:{member:'Larry',role:'admin',history:[],permissions:{Larry:{finance:true}}}})
 })
 await page.goto('/');await expect(page.locator('.home-dashboard')).toBeVisible()
 const nav=page.getByRole('complementary',{name:'Primary navigation'}),menu=page.getByRole('button',{name:'Menu',exact:true})
 if(page.viewportSize().width<=760)await menu.click()
 await nav.getByRole('button',{name:'Finance',exact:true}).click();await nav.getByRole('button',{name:'Cash Forecast',exact:true}).click()
 const collapse=page.getByRole('button',{name:'Collapse navigation',exact:true});if(await collapse.isVisible())await collapse.click()
 if(page.viewportSize().width<=760&&await menu.getAttribute('aria-expanded')==='true')await menu.click()
 const toggle=page.locator('.finance-forecast-actuals');await expect(toggle).toBeEnabled();if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click()
 return {date,prepared,executed,finance:()=>finance}
}
test('manual matching works on each device with review, cancellation and retained pending status',async({page},info)=>{
 const state=await setup(page)
 if(info.project.name==='iphone')await page.locator(`.finance-calendar-mobile-agenda > [data-agenda-date="${state.date}"]`).click()
 else await page.locator('.cal-cell.is-today').press('Enter')
 const detail=page.getByRole('complementary',{name:'Selected day details'})
 await detail.getByRole('button',{name:'Match to projection',exact:true}).click()
 let dialog=page.getByRole('dialog',{name:'Match to projection',exact:true})
 await expect(dialog).toContainText('Pending')
 await dialog.getByLabel('Projection to match').selectOption(`${state.date}:bill`)
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();expect(state.prepared).toHaveLength(0)
 await detail.getByRole('button',{name:'Match to projection',exact:true}).click()
 dialog=page.getByRole('dialog',{name:'Match to projection',exact:true})
 await dialog.getByLabel('Projection to match').selectOption(`${state.date}:bill`)
 await dialog.getByRole('button',{name:'Review match',exact:true}).click()
 const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
 await expect(review).toContainText('This is pending, not a cleared payment')
 expect(state.executed).toHaveLength(0);expect(state.prepared[0].operation.payload.reconciliation.manual).toBe(true)
 await review.getByRole('button',{name:'Apply approved changes',exact:true}).click();await expect(review).not.toBeVisible()
 expect(state.finance().transactions.find(row=>row.reconciliation).reconciliation.actualId).toBe('bank-debit')
 await page.reload()
 // Persistent server state, rather than a transient dragged-card flag, owns the link.
 expect(state.finance().transactions.find(row=>row.reconciliation).freq).toBe('once')
})
test('desktop dragging an actual onto a projection preselects the pair without saving',async({page},info)=>{
 test.skip(info.project.name!=='desktop-chromium','Desktop drag gesture')
 const state=await setup(page),cell=page.locator('.cal-cell.is-today')
 await cell.locator('.finance-calendar-event--actual').dragTo(cell.locator('.finance-calendar-event').filter({hasText:'Household payment'}))
 const dialog=page.getByRole('dialog',{name:'Match to projection',exact:true})
 await expect(dialog.getByLabel('Projection to match')).toHaveValue(`${state.date}:bill`)
 await expect(dialog.getByRole('button',{name:'Review match',exact:true})).toBeEnabled()
 expect(state.prepared).toHaveLength(0);expect(state.executed).toHaveLength(0)
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
})
