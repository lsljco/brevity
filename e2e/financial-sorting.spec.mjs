import {test,expect} from '@playwright/test'
import {mockBackend} from './home-fixtures.mjs'
async function navigate(page,view){
 const nav=page.getByRole('complementary',{name:'Primary navigation'}),menu=page.getByRole('button',{name:'Menu',exact:true})
 if(page.viewportSize().width<=760&&await menu.getAttribute('aria-expanded')!=='true')await menu.click()
 await nav.getByRole('button',{name:'Finance',exact:true}).click();await nav.getByRole('button',{name:view,exact:true}).click()
 const collapse=page.getByRole('button',{name:'Collapse navigation',exact:true});if(await collapse.isVisible())await collapse.click()
}
async function setup(page){
 await mockBackend(page)
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date()),old=new Date(Date.parse(date+'T12:00:00Z')-86400000).toISOString().slice(0,10)
 const actuals=Array.from({length:61},(_,i)=>({id:`record-${i}`,name:i===60?'Alpha last-page purchase':`Zulu purchase ${String(i).padStart(2,'0')}`,date:i===60?old:date,accountId:'unlinked',amount:i===55?10000:i===60?-150:i+1,pending:i===0,category:i===60?'Food':'Utilities'}))
 const directory={version:1,isAdmin:true,vendors:[{id:'a',name:'Alpha vendor',archived:false},{id:'z',name:'Zulu vendor',archived:false}],links:Object.fromEntries(actuals.filter(row=>row.id!=='record-0').map(row=>[`posted:${row.id}`,row.id==='record-60'?'a':'z']))}
 const finance={calendarDataVersion:6,accounts:[{id:'a1',name:'Operating Account',type:'checking',plaidAccountId:'bank',plaidType:'depository',plaidSubtype:'checking',plaidCurrentBalance:1000,balance:1000}],transactions:[]},mutations=[]
 await page.route('**/.netlify/functions/finance-vendors*',r=>r.fulfill({json:directory}))
 await page.route('**/.netlify/functions/household-state*',r=>r.fulfill({json:{records:{lslj_finance_v9:{value:JSON.stringify(finance),version:1,updatedAt:new Date().toISOString()},plaid_actuals_cache:{value:JSON.stringify(actuals),version:1,updatedAt:new Date().toISOString()}},serverTime:new Date().toISOString()}}))
 await page.route('**/.netlify/functions/plaid-transactions*',r=>r.fulfill({json:{transactions:actuals,errors:[],syncedAt:new Date().toISOString()}}))
 await page.route('**/.netlify/functions/brevity-assistant-actions*',r=>{if(r.request().method()==='POST')mutations.push(r.request().postDataJSON());return r.fulfill({json:{member:'Larry',role:'admin',history:[],permissions:{Larry:{finance:true}}}})})
 await page.goto('/');await expect(page.locator('.home-dashboard')).toBeVisible()
 return {actuals,mutations}
}
test('bank ledger headers and sort controls order all pages by date, description, category, vendor and signed amount while retaining selection',async({page})=>{
 const state=await setup(page);await navigate(page,'Accounts')
 const review=page.getByRole('region',{name:'Review account links'})
 await review.getByLabel('Include categorized transactions',{exact:true}).check()
 await review.getByRole('button',{name:/Bank group 1/}).click()
 const ledger=page.getByRole('region',{name:'Bank transaction ledger'}),table=ledger.getByRole('table',{name:'Bank transactions'}),rows=table.locator('tbody tr')
 await expect(rows).toHaveCount(50)
 await ledger.getByRole('button',{name:/Select all .* matching records/}).click()
 const selected=await ledger.locator('strong').innerText()
 await ledger.getByRole('button',{name:'Next',exact:true}).click()
 await expect(rows).toHaveCount(11)
 await table.getByRole('button',{name:'Sort by Description',exact:true}).click()
 await expect(rows.first()).toContainText('Alpha last-page purchase')
 await expect(ledger).toContainText('Page 1 of 2')
 await expect(ledger.locator('strong')).toHaveText(selected)
 await expect(ledger.getByLabel('Sort bank transactions by',{exact:true})).toHaveValue('description')
 for(const [field,key,first] of [['Date','date','Alpha last-page purchase'],['Category','category','Food'],['Vendor','vendor','Alpha vendor'],['Amount','amount','$10,000.00']]){
  await ledger.getByLabel('Sort bank transactions by',{exact:true}).selectOption(key)
  await ledger.getByLabel('bank transactions sort direction',{exact:true}).selectOption('asc')
  await expect(rows.first()).toContainText(first)
  await expect(table.getByRole('columnheader',{name:field,exact:true})).toHaveAttribute('aria-sort','ascending')
 }
 await table.getByRole('button',{name:'Sort by Amount',exact:true}).click()
 await expect(rows.first()).toContainText('+$150.00')
 await expect(ledger.getByLabel('bank transactions sort direction',{exact:true})).toHaveValue('desc')
 await table.getByRole('button',{name:'Sort by Status',exact:true}).click();await expect(rows.first()).toContainText('Pending')
 await table.getByRole('button',{name:'Restore original order',exact:true}).click()
 await expect(ledger.getByLabel('Sort bank transactions by',{exact:true})).toHaveValue('')
 await expect(ledger.locator('strong')).toHaveText(selected)
 expect(state.mutations).toHaveLength(0)
 expect(state.actuals.at(-1).name).toBe('Alpha last-page purchase')
})
test('chart of accounts uses accessible ascending and descending column headers',async({page})=>{
 const state=await setup(page);await navigate(page,'Accounting')
 const table=page.getByRole('table',{name:'Chart of accounts'})
 await table.getByRole('button',{name:'Sort by Category',exact:true}).click()
 await expect(table.getByRole('columnheader',{name:'Category',exact:true})).toHaveAttribute('aria-sort','ascending')
 await table.getByRole('button',{name:'Sort by Category',exact:true}).click()
 await expect(table.getByRole('columnheader',{name:'Category',exact:true})).toHaveAttribute('aria-sort','descending')
 await expect(table.getByRole('button',{name:'Sort by Action',exact:true})).toHaveCount(0)
 expect(state.mutations).toHaveLength(0)
})
