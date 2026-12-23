
async function openSettingsSection(page, title='Archive & History') {
 const menu=page.getByRole('button',{name:'Menu',exact:true})
 const drawer=page.locator('#primary-navigation-drawer')
 if(await menu.isVisible()&&!((await drawer.getAttribute('class'))||'').includes('is-expanded'))await menu.click()
 await page.getByRole('button',{name:'Open settings',exact:true}).click()
 const collapse=page.getByRole('button',{name:'Collapse navigation',exact:true})
 if(await collapse.isVisible())await collapse.click()
 const section=page.locator('.settings-page details').filter({has:page.locator('summary').filter({hasText:new RegExp('^'+title.replace('&','&')+'$')})})
 if(!(await section.getAttribute('open')!==null))await section.locator('summary').click()
 return section
}
async function openSavedMeetings(page) {
 const section=await openSettingsSection(page)
 await section.getByRole('button',{name:'Meeting History',exact:true}).click()
}
async function openTodayDetails(page) {
  await expect(page.locator('.today-dashboard')).toBeVisible()
  const collapse=page.getByRole('button',{name:'Collapse navigation',exact:true})
  const restore=(page.viewportSize()?.width||1440)<700&&await collapse.isVisible()
  if(restore)await collapse.click()
  for (const title of ['Weather','Pillar details & resources','Nutrition goals & food logged','Earlier work & daily briefing','Household details & responsibility updates','Health care coordination','Education, finance & ministry','Household readiness & settings','Assistant settings & administration']) {
    const summary=page.locator('details:not([open]) > summary').filter({hasText:new RegExp('^'+title+'$')})
    if(await summary.count())await summary.click()
  }
  if(restore)await page.getByRole('button',{name:'Menu',exact:true}).click()
}
import { test, expect } from '@playwright/test'
import {projectImageSourceKey} from '../src/homehq/projectImageModel.js'
test.use({launchOptions:{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']},permissions:['microphone']})

test('approved Cash Forecast layout keeps selected-day details alongside the calendar',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Cash Forecast',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  const toolbar=page.locator('.finance-forecast-toolbar')
  await expect(toolbar).toBeVisible()
  await expect(page.locator('.finance-forecast-details')).not.toHaveAttribute('open','')
  await expect(page.locator('.finance-forecast-reconciliation')).not.toHaveAttribute('open','')
  await toolbar.locator('.finance-forecast-accounts > summary').click()
  await expect(page.getByRole('navigation',{name:'Finance account filters'})).toBeVisible()
  await toolbar.locator('.finance-forecast-accounts > summary').press('Escape')
  await expect(page.getByRole('navigation',{name:'Finance account filters'})).not.toBeVisible()
  if(testInfo.project.name==='iphone')await page.locator('.finance-calendar-mobile-agenda > [role="button"]').first().click()
  else await page.locator('.cal-cell.is-today').press('Enter')
  const detail=page.getByRole('complementary',{name:'Selected day details'})
  await expect(detail).toBeVisible()
  if(testInfo.project.name!=='iphone'){
    const calendarBox=await page.locator('.finance-forecast-calendar').boundingBox(),detailBox=await detail.boundingBox()
    expect(Math.abs(detailBox.y-calendarBox.y)).toBeLessThan(5)
    expect(detailBox.x).toBeGreaterThan(calendarBox.x+calendarBox.width*.4)
  }
  await page.locator('.app-main').evaluate(el=>{el.scrollTop=0})
  await page.screenshot({path:testInfo.outputPath('approved-cash-forecast.png'),fullPage:false})
  if(testInfo.project.name==='desktop-chromium'){
    await page.setViewportSize({width:1440,height:1100})
    await page.locator('.app-main').evaluate(el=>{el.scrollTop=0})
    await page.screenshot({path:testInfo.outputPath('cash-forecast-desktop-full.png')})
  }
  await expect(detail).toContainText('Scheduled expenses')
  await expect(page.locator('.app-support-tools')).toHaveCount(0)
  await detail.getByRole('button',{name:'Close day details'}).click()
  await expect(detail).toHaveCount(0)
  await toolbar.getByRole('button',{name:'Check against bank',exact:true}).click()
  await expect(page.getByRole('region',{name:'Automatic reconciliation recommendations'})).toBeVisible()
  await toolbar.getByRole('button',{name:'Next financial calendar month'}).click()
  await expect(detail).toHaveCount(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true)
})

const dateKey=()=>{
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(part=>[part.type,part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}
const plan=(date=dateKey())=>{const today=date;return{id:`daily-plan-${today}`,date:today,theme:'Steady stewardship',dayObjective:'Execute today well.',governingPrinciple:'Do the known work.',successStandard:'Critical commitments complete.',topPriorities:[{id:'p1',title:'Protect the household rhythm',owner:'Family',status:'pending',priority:'high',participants:[]},{id:'p2',title:'Complete today’s essential commitments',owner:'Larry',status:'pending',priority:'high',participants:[]},{id:'p3',title:'Prepare tomorrow before closeout',owner:'Family',status:'pending',priority:'normal',participants:[]}],spiritual:{owner:'',scope:'household',scripture:['Psalm 1:3'],devotionFocus:'Shared household devotion',prayerFocus:['Wisdom'],discussionPrompts:[],obedienceAction:'Practice the teaching.',todayFocus:'Weekly Word',sermonNotes:{documentTitle:'Weekly Word',sevenDayFormationPlan:Array.from({length:7},(_,index)=>({title:`Day ${index+1}`,scripture:'Psalm 1:3',paragraphs:['Shared household devotion'],steps:['Practice the teaching.']}))},sermonSource:{active:true,activeVersion:2,sourceHash:'a'.repeat(64),sermonDate:today,title:'Weekly Word'}},health:{owner:'Terica',breakfast:'Eggs',lunch:'Chicken and vegetables',dinner:'Fish and vegetables',snacks:'Fruit',hydration:'Water',groceries:[],nextDayPrep:''},fitness:{owner:'Larry',location:'Lifetime Gym',participants:[],workout:'Strength',objective:'Train',departureTime:'',returnTime:'',stepGoal:10000,recovery:'',requiresDecision:false},household:{owner:'Larry',appointments:[],priorities:Array.from({length:4},(_,index)=>({id:`household-${index+1}`,title:`Household attention item ${index+1}`,status:'pending',priority:'normal'})),errands:[],openItems:[]},education:{owner:'Larry',thinkTankTopic:'',thinkTankDeliverable:'',isaiah:{owner:'Family',readingMinutes:20,sightWordsMinutes:10,comprehensionMinutes:10,mathMinutes:10,notes:''}},finance:{owner:'Larry',bills:[],purchases:[],transfers:[],accountsToFund:[],incomePipeline:[],decisionRule:''},ministry:{owners:['Larry','Lorenzo'],meetings:[],contentFocus:'',fellowshipFollowUps:[],prayerNeeds:[]},assignments:[],decisions:[],dayparts:[],recap:{wins:[],carryovers:[],lessons:[],tomorrowPrep:[],completedAt:''},version:1}}
const cashForecastRecords=()=>{
  const updatedAt=new Date().toISOString()
  const today=dateKey()
  const finance={calendarDataVersion:6,accounts:[{id:'a1',name:'Operating Account',type:'checking',balance:1000,plaidAccountId:'plaid-operating',plaidType:'depository',plaidSubtype:'checking',plaidCurrentBalance:1000}],transactions:[{id:'planned-grocery',name:'Planned groceries',type:'expense',amount:40,acct:'a1',freq:'once',start:today,end:today}]}
  const actuals=[
    {id:'bank-transfer',accountId:'plaid-operating',name:'Capital One payment',originalStatement:'PAYMENT TO CAPITAL ONE',category:'TRANSFER_OUT',amount:75,date:today,pending:false},
    {id:'bank-grocery',accountId:'plaid-operating',name:'Neighborhood Market',category:'FOOD_AND_DRINK',amount:25,date:today,pending:false},
    {id:'bank-pending',accountId:'plaid-operating',name:'Gas station authorization',category:'TRANSPORTATION',amount:30,date:today,pending:true},
  ]
  return Object.fromEntries(Object.entries({lslj_finance_v9:finance,plaid_actuals_cache:actuals}).map(([key,value])=>[key,{key,value:JSON.stringify(value),version:1,updatedAt}]))
}
const alreadyLinkedAccountRecords=()=>{
  const updatedAt=new Date().toISOString()
  const finance={calendarDataVersion:6,accounts:[
    {id:'operating',name:'Operating Account',type:'checking',balance:100,plaidAccountId:'bank-operating'},
    {id:'projects',name:'Renovation / Projects',type:'checking',balance:200,plaidAccountId:'bank-projects'},
    {id:'savings',name:'LSLJ Savings',type:'savings',balance:300,plaidAccountId:'bank-savings'},
  ],transactions:[]}
  return {lslj_finance_v9:{key:'lslj_finance_v9',value:JSON.stringify(finance),version:1,updatedAt}}
}
const scenarioRecords=()=>{
  const value={expenseMode:'scenario',planningExpense:23812.11,scenarios:[{id:'current',title:'Current',description:'What household cash flow looks like today.',incomes:[{id:'salary',description:'LS Genesco Inc.',monthlyNet:8164,annualGross:134000,contribution:11,remote:true,employment:'Perm',notes:''}]}]}
  return{brevity_finance_scenarios_v1:{key:'brevity_finance_scenarios_v1',value:JSON.stringify(value),version:2,updatedAt:new Date().toISOString()}}
}
const householdMaintenanceRecords=()=>({brevity_household_maintenance_v1:{key:'brevity_household_maintenance_v1',value:JSON.stringify({version:4,trackingStartedOn:'2026-09-01',occurrences:{},completions:{}}),version:2,updatedAt:new Date().toISOString()}})
const intelligenceRecords=()=>{const updatedAt=new Date().toISOString(),today=dateKey();return{
  brevity_household_intelligence_v1:{key:'brevity_household_intelligence_v1',value:JSON.stringify({schemaVersion:1,targets:[{id:'larry-finance',member:'Larry',pillarId:'finance',label:'Finance review',targetCount:2,frequency:'period',weight:1,active:true}],rules:[],overrides:{},privacy:{Larry:{details:true}}}),version:1,updatedAt},
  family_calendar_events_v1:{key:'family_calendar_events_v1',value:JSON.stringify([{id:'finance-done',title:'Daily finance review',date:today,owner:'Larry',pillar:'finance',completed:true,minutes:30},{id:'finance-open',title:'Weekly finance review',date:today,owner:'Larry',pillar:'finance',minutes:60}]),version:1,updatedAt},
}}
const projectRecords=()=>({homehq_items_v1:{key:'homehq_items_v1',value:JSON.stringify([{id:'kitchen-1',vendorId:'project-vendor',title:'Kitchen refresh',type:'Renovation',room:'Kitchen',roomCustom:'',status:'In Progress',priority:'High',startDate:'2026-09-10',due:'2026-10-15',estcost:'12000.00',actcost:'1400.00',notes:'Preserve the stone.',raci:{responsible:['Larry'],accountable:[],consulted:[],informed:[]},cname:'',cphone:'',cemail:'',caddress:'',bizLicense:false,coi:false,workersComp:false,photos:[],files:[]}]),version:0,updatedAt:new Date().toISOString()}})
const debtPaymentRecords=()=>{
  const records=cashForecastRecords(),actuals=JSON.parse(records.plaid_actuals_cache.value)
  actuals.push({id:'bank-mortgage',accountId:'plaid-operating',name:'Mortgage payment',originalStatement:'MONTHLY MORTGAGE PAYMENT',category:'MORTGAGE',amount:3000,date:dateKey(),pending:false})
  records.plaid_actuals_cache.value=JSON.stringify(actuals)
  records.brevity_finance_debts_v1={key:'brevity_finance_debts_v1',value:JSON.stringify([{id:'mortgage',creditor:'Mortgage lender',accountName:'Home mortgage',debtType:'Mortgage',status:'Active',originalBalance:400000,currentBalance:300000,interestRate:6,interestMethod:'Amortized APR',paymentsPerYear:12,fixedInterestAmount:0,minimumPayment:2800,dueDay:1,paymentMatchText:'MORTGAGE',notes:'',payments:[]}]),version:3,updatedAt:new Date().toISOString()}
  return records
}
const mealPlanResponse=(addedMeal=null)=>{
  const now=new Date().toISOString(),start=dateKey()
  const meals=[
    {id:'breakfast-eggs',mealType:'breakfast',name:'Eggs and Toast',description:'Eggs and whole-grain toast.',prepMinutes:10,totalMinutes:10,serving:'1 plate',macros:{calories:350,proteinGrams:22,carbohydrateGrams:30,fatGrams:14}},
    {id:'lunch-chicken',mealType:'lunch',name:'Chicken and Vegetables',description:'Grilled chicken with vegetables.',prepMinutes:15,totalMinutes:15,serving:'1 plate',macros:{calories:480,proteinGrams:48,carbohydrateGrams:32,fatGrams:18}},
    {id:'dinner-fish',mealType:'dinner',name:'Fish and Vegetables',description:'Roasted fish with vegetables.',prepMinutes:20,totalMinutes:20,serving:'1 plate',macros:{calories:520,proteinGrams:46,carbohydrateGrams:38,fatGrams:20}},
    ...(addedMeal?[addedMeal]:[]),
  ]
  const days=Array.from({length:7},(_,index)=>{
    const date=new Date(`${start}T12:00:00.000Z`);date.setUTCDate(date.getUTCDate()+index)
    const dateValue=date.toISOString().slice(0,10)
    return{id:`meal-plan-${dateValue}`,date:dateValue,version:1,meals:{breakfast:'breakfast-eggs',lunch:'lunch-chicken',dinner:'dinner-fish'},substitutions:{},resolvedMeals:{breakfast:meals[0],lunch:meals[1],dinner:meals[2]},createdAt:now,updatedAt:now}
  })
  return{householdId:'lslj-family',startDate:start,days,library:meals,libraryVersion:0,librarySummary:{total:meals.length,counts:{breakfast:1+(addedMeal?1:0),lunch:1,dinner:1}}}
}
async function mockBackend(page,{financeFixture=false,accountLinkFixture=false,alreadyLinkedExtrasFixture=false,scenarioFixture=false,debtPaymentFixture=false,householdTaskFixture=false,projectFixture=false,intelligenceFixture=false,sessionMember='Larry',sessionRole='admin'}={}){
  let addedMeal=null
  await page.route('**/.netlify/functions/**',async route=>{
    const url=new URL(route.request().url()),path=url.pathname,action=url.searchParams.get('action')
    let body={}
    if (path.endsWith('/daily-briefing')) return route.fulfill({json:{brief:{member:sessionMember,date:dateKey(),items:[],gaps:[],sources:{}},revision:'brief-v1',acknowledged:false,household:[],finance:null}})
    if(path.endsWith('/household-auth')&&action==='session')body={authenticated:true,member:sessionMember,role:sessionRole,bootstrapRequired:false}
    else if(path.endsWith('/household-auth')&&action==='members')body={members:[]}
    else if(path.endsWith('/household-state')){
      if(route.request().method()==='PUT'){
        const payload=route.request().postDataJSON()
        body={conflict:false,record:{...payload,version:Number(payload.expectedVersion||0)+1,updatedAt:new Date().toISOString(),updatedBy:'Larry'}}
      }else body={records:intelligenceFixture?intelligenceRecords():projectFixture?projectRecords():householdTaskFixture?householdMaintenanceRecords():scenarioFixture?scenarioRecords():debtPaymentFixture?debtPaymentRecords():alreadyLinkedExtrasFixture?alreadyLinkedAccountRecords():(financeFixture||accountLinkFixture)?cashForecastRecords():{},serverTime:new Date().toISOString()}
    }else if(path.endsWith('/household-data'))body={householdId:'lslj-family',plan:plan(url.searchParams.get('date')||dateKey())}
    else if(path.endsWith('/household-performance-evidence'))body={member:sessionMember,dailyPlans:intelligenceFixture?[{date:dateKey(),assignments:[{id:'fitness-saved',title:'Saved strength workout',owner:'Larry',pillar:'fitness',status:'pending'}],decisions:[]}]:[],reportedActivities:[],unavailable:[]}
    else if(path.endsWith('/meal-plans')){
      if(route.request().method()==='POST'){
        const payload=route.request().postDataJSON()
        addedMeal={...payload,id:'custom-breakfast-browser-test',custom:true,image:'/.netlify/functions/meal-images?id=custom-breakfast-browser-test'}
        body={meal:addedMeal}
      }else body=mealPlanResponse(addedMeal)
    }
    else if(path.endsWith('/meal-nutrition-job-status'))body={state:'ready',nutrition:{
      ingredients:[
        {input:'2 cups Pearl Milling Company pancake mix',resolvedName:'Pearl Milling Company pancake mix',amountDescription:'2 cups',basis:'Package-label estimate',confidence:'medium',macros:{calories:1200,proteinGrams:24,carbohydrateGrams:252,fatGrams:6}},
        {input:'1 cup water',resolvedName:'Water',amountDescription:'1 cup',basis:'Water',confidence:'high',macros:{calories:0,proteinGrams:0,carbohydrateGrams:0,fatGrams:0}},
        {input:'1 stick salted butter',resolvedName:'Salted butter',amountDescription:'1 stick',basis:'Standard portion estimate',confidence:'high',macros:{calories:810,proteinGrams:1,carbohydrateGrams:0,fatGrams:92}},
      ],
      yieldQuantity:12,yieldUnit:'pancakes',serving:'1 pancake',batchMacros:{calories:2010,proteinGrams:25,carbohydrateGrams:252,fatGrams:98},perServingMacros:{calories:167.5,proteinGrams:2.1,carbohydrateGrams:21,fatGrams:8.2},warnings:['Confirm the exact package label.'],nutritionBasis:'Calculated by Brevity from the measured ingredient list.',
    }}
    else if(path.endsWith('/recipe-import'))body={recipe:{
      mealType:'breakfast',name:'Fluffy Golden Pancakes',description:'A family breakfast.',
      ingredients:['2 cups Pearl Milling Company pancake mix','1 cup water','1 stick salted butter'],
      prepMinutes:5,cookMinutes:15,totalMinutes:20,image:'https://recipes.example.com/pancakes.jpg',
      yieldQuantity:12,yieldUnit:'pancakes',sourceUrl:'https://recipes.example.com/pancakes',sourceName:'recipes.example.com',missingFields:[],
    }}
    else if(path.endsWith('/icloud-calendar'))body={events:[],connected:true,syncedAt:new Date().toISOString()}
    else if(path.endsWith('/plaid-accounts'))body=alreadyLinkedExtrasFixture?{
      connected:true,balanceMode:'live',balanceProvenance:'plaid.accountsBalanceGet',syncedAt:new Date().toISOString(),errors:[],requiresUpdate:[],
      accountSourceReceipt:{payload:'test',signature:'a'.repeat(64)},
      accounts:[
        {accountId:'bank-operating',itemId:'item-1',institution:'Pinnacle',name:'Operating Account',type:'depository',subtype:'checking',mask:'2200',balance:150.58},
        {accountId:'bank-projects',itemId:'item-1',institution:'Pinnacle',name:'Renovation / Projects',type:'depository',subtype:'checking',mask:'4607',balance:1052.51},
        {accountId:'bank-savings',itemId:'item-1',institution:'Pinnacle',name:'LSLJ Savings',type:'depository',subtype:'savings',mask:'9638',balance:13000.20},
        ...Array.from({length:10},(_,index)=>({accountId:`untracked-${index}`,itemId:'item-1',institution:'Pinnacle',name:`Untracked ${index}`,type:'depository',subtype:'checking',mask:`10${String(index).padStart(2,'0')}`,balance:index})),
      ],
    }:accountLinkFixture?{
      connected:true,balanceMode:'live',balanceProvenance:'plaid.accountsBalanceGet',syncedAt:new Date().toISOString(),errors:[],requiresUpdate:[],
      accountSourceReceipt:{payload:'test',signature:'a'.repeat(64)},
      accounts:[
        {accountId:'bank-checking',itemId:'item-1',institution:'Pinnacle',name:'Personal Checking',type:'depository',subtype:'checking',mask:'0607',balance:756.74},
        {accountId:'bank-savings',itemId:'item-1',institution:'Pinnacle',name:'Personal Savings',type:'depository',subtype:'savings',mask:'4412',balance:2400},
      ],
    }:{connected:false,accounts:[],errors:[],syncedAt:new Date().toISOString()}
    else if(path.endsWith('/plaid-transactions'))body=alreadyLinkedExtrasFixture
      ? url.searchParams.get('refresh_only')==='1'
          ? {connected:true,transactions:[],errors:[],refresh:{requested:true,requestedAt:'2026-09-08T23:00:00.000Z',accepted:1,errors:[]}}
          : url.searchParams.get('refresh_status')==='1'
            ? {connected:true,transactions:[],errors:[],refresh:{requested:true,requestedAt:'2026-09-08T23:00:00.000Z',accepted:1,completed:1,stillProcessing:false,errors:[]}}
            : {connected:true,mode:'incremental',transactions:[],removed:[],errors:[],syncedAt:new Date().toISOString(),successfulInstitutions:['Pinnacle'],sourceReceipts:[{cursorIdentity:'item-1',batchId:'a'.repeat(64)}]}
      : {connected:false,transactions:[],errors:[]}
    else if(path.endsWith('/brevity-assistant-actions')&&action==='prepare-direct'){
      const input=route.request().postDataJSON(),operation=input.operation||input.operations?.[0]
      body={proposal:{id:'direct-review-proposal',summary:input.summary,risk:operation?.payload?.applyToExisting?'strong-confirmation':'confirmation',operations:[{...operation,id:'direct-review-operation',domain:'finance',allowedScopes:['this-item'],defaultScope:'this-item',risk:operation?.payload?.applyToExisting?'strong-confirmation':'confirmation'}]}}
    }
    else if(path.endsWith('/brevity-assistant-actions')&&action==='prepare-meal'){
      const input=route.request().postDataJSON()
      body={proposal:{id:'meal-review-proposal',summary:`Replace ${input.mealType} on ${input.date}`,risk:'confirmation',operations:[{id:'meal-review-operation',type:'meal.substitute',domain:'planning',description:'Replace Eggs and Toast with Saturday Pancakes',targetId:'breakfast-eggs',targetDate:input.date,payload:{mealType:input.mealType,mealId:input.mealId},allowedScopes:['this-item'],defaultScope:'this-item',risk:'confirmation'}]}}
    }
    else if(path.endsWith('/health-alerts'))body={alerts:[]}
    else if(path.endsWith('/weather')){
      const targetDate=url.searchParams.get('date')||dateKey()
      body={location:{name:'Johns Creek, GA',timezone:'America/New_York'},targetDate,isCurrentDay:targetDate===dateKey(),current:{observedAt:`${dateKey()}T09:15`,temperature:74,apparentTemperature:75,humidity:61,precipitation:0,windSpeed:5,condition:'Mostly clear',icon:'cloud-sun'},day:{high:82,low:66,precipitationProbability:35,sunrise:`${targetDate}T07:18`,sunset:`${targetDate}T19:43`},periods:[['Morning',70,'Mostly clear','cloud-sun',5],['Midday',79,'Partly cloudy','cloud-sun',10],['Afternoon',82,'Light rain','cloud-rain',35],['Evening',73,'Partly cloudy','cloud-sun',20]].map(([label,temperature,condition,icon,precipitationProbability])=>({label,temperature,apparentTemperature:temperature,condition,icon,precipitationProbability,windSpeed:5,time:`${targetDate}T12:00`})),updatedAt:new Date().toISOString(),source:'Open-Meteo',stale:false}
    }
    else if(path.endsWith('/alignment-meeting-analyze'))body={summary:'The household aligned meals and fitness.',unresolved:[],changes:{health:{lunch:'Alignment meeting lunch'},fitness:{participants:['Javin'],stepGoal:9000}}}
    else if(path.endsWith('/onedrive-status'))body={configured:true,connected:true,changeRequired:false,connection:{account:'test'}}
    else if(path.endsWith('/sermon-device-rescue'))body={sermons:[],imports:[]}
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)})
  })
}
async function openMenuIfMobile(page,testInfo){if(testInfo.project.name==='iphone'){const drawer=page.locator('#primary-navigation-drawer');if(!(await drawer.getAttribute('class')||'').includes('is-expanded'))await page.getByRole('button',{name:'Menu'}).click();await expect(drawer).toHaveClass(/is-expanded/)}}
async function closeMenuIfMobile(page,testInfo){if(testInfo.project.name==='iphone'){const drawer=page.locator('#primary-navigation-drawer');if((await drawer.getAttribute('class')||'').includes('is-expanded'))await page.getByRole('button',{name:'Collapse navigation'}).click();await expect(drawer).not.toHaveClass(/is-expanded/)}}

test.beforeEach(async({page},testInfo)=>{if(process.env.PREVIEW_BASE_URL)await page.route('**/.netlify/scripts/cdp',route=>route.abort());const ownerLifecycle=testInfo.title.includes('chore owner completes');await mockBackend(page,{financeFixture:testInfo.title.includes('Cash Forecast')||testInfo.title.includes('Projected Expenses')||testInfo.title.includes('categorization rules')||testInfo.title.includes('transaction category')||testInfo.title.includes('transaction metadata'),accountLinkFixture:testInfo.title.includes('account-link repair'),alreadyLinkedExtrasFixture:testInfo.title.includes('already-linked'),scenarioFixture:testInfo.title.includes('Scenario Modeling edits'),debtPaymentFixture:testInfo.title.includes('applies posted bank activity'),householdTaskFixture:testInfo.title.includes('starts an assigned household task')||ownerLifecycle,projectFixture:testInfo.title.includes('Project review repairs'),intelligenceFixture:testInfo.title.includes('Household Intelligence dashboard'),sessionMember:ownerLifecycle?'Javin':'Larry',sessionRole:ownerLifecycle?'member':'admin'});await page.goto('/?view=today');if(process.env.PREVIEW_BASE_URL)await page.addStyleTag({content:'[data-netlify-deploy-id]{display:none!important}'});await expect(page.locator('.app-shell')).toBeVisible({timeout:process.env.PREVIEW_BASE_URL?20000:7000});await openTodayDetails(page)})

test('expanded side panel remains expanded while navigating until its toggle is used',async({page},testInfo)=>{
  const drawer=page.locator('#primary-navigation-drawer')
  if(!(await drawer.getAttribute('class')||'').includes('is-expanded')){
    await page.getByRole('button',{name:testInfo.project.name==='iphone'?'Menu':'Expand navigation'}).click()
  }
  await expect(drawer).toHaveClass(/is-expanded/)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await expect(drawer).toHaveClass(/is-expanded/)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Dashboard',exact:true}).click()
  await expect(drawer).toHaveClass(/is-expanded/)
  await page.getByRole('button',{name:'Collapse navigation'}).click()
  await expect(drawer).not.toHaveClass(/is-expanded/)
})

test('iPad sidebar stays open after content taps, rotation, and reload until explicitly collapsed',async({page},testInfo)=>{
  test.skip(!testInfo.project.name.startsWith('tablet'),'iPad-specific persistent navigation')
  const drawer=page.locator('#primary-navigation-drawer')
  if((await drawer.getAttribute('class')||'').includes('is-expanded'))await page.getByRole('button',{name:'Collapse navigation'}).click()
  await page.getByRole('button',{name:'Expand navigation'}).click()
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Dashboard',exact:true}).click()
  await expect(page.getByRole('button',{name:'Close navigation',exact:true})).toBeHidden()
  // A real content click must reach the workspace, without a dismissing overlay.
  await page.locator('.app-main').click({position:{x:300,y:120}})
  await expect(drawer).toHaveClass(/is-expanded/)
  const bounds=await page.evaluate(()=>({sidebar:document.querySelector('#primary-navigation-drawer').getBoundingClientRect().right,main:document.querySelector('.app-main').getBoundingClientRect().left}))
  expect(bounds.main).toBeGreaterThanOrEqual(bounds.sidebar-1)
  await page.setViewportSize(testInfo.project.name==='tablet'?{width:1194,height:834}:{width:834,height:1194})
  await expect(drawer).toHaveClass(/is-expanded/)
  await page.reload();await openTodayDetails(page)
  await expect(drawer).toHaveClass(/is-expanded/)
  await page.getByRole('button',{name:'Collapse navigation'}).click()
  await expect(drawer).not.toHaveClass(/is-expanded/)
  await page.reload();await openTodayDetails(page)
  await expect(drawer).not.toHaveClass(/is-expanded/)
  await page.getByRole('button',{name:'Expand navigation'}).click()
  await expect(drawer).toHaveClass(/is-expanded/)
})

test('Today surfaces populated Daily Outcomes from the daily plan',async({page})=>{for(const outcome of ['Protect the household rhythm','Complete today’s essential commitments','Prepare tomorrow before closeout'])await expect(page.getByRole('region',{name:'Today’s Outcomes'}).getByText(outcome)).toBeVisible();await expect(page.locator('body')).not.toContainText('Outcome not set')})

test('Household Intelligence dashboard separates metrics and opens an auditable score drilldown',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Household Management',exact:true}).click()
  await page.getByRole('button',{name:'Household Intelligence',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await expect(page.getByRole('heading',{name:'Household Intelligence',exact:true})).toBeVisible()
  await expect(page.getByText('Pillar Attainment',{exact:true}).first()).toBeVisible()
  await expect(page.getByText('Plan Adherence',{exact:true}).first()).toBeVisible()
  await expect(page.getByText('Time Allocation',{exact:true}).first()).toBeVisible()
  await expect(page.getByRole('heading',{name:'Member Scorecard'})).toBeVisible()
  const layout=await page.locator('.hpi-page').evaluate(el=>{
    const main=el.closest('.app-main').getBoundingClientRect()
    return {right:main.right,left:main.left,cards:[...el.querySelectorAll('.hpi-pillars>article')].map(card=>({left:card.getBoundingClientRect().left,right:card.getBoundingClientRect().right})),pageWidth:el.clientWidth,contentWidth:el.scrollWidth}
  })
  expect(layout.contentWidth).toBeLessThanOrEqual(layout.pageWidth+1)
  for(const card of layout.cards){expect(card.left).toBeGreaterThanOrEqual(layout.left);expect(card.right).toBeLessThanOrEqual(layout.right+1)}
  const fitness=page.locator('.hpi-pillars article').filter({hasText:'Physical Fitness'})
  await expect(fitness).toContainText('Potential 100% if remaining planned work is completed')
  await expect(fitness.getByLabel('Actual attainment: Off Track')).toBeVisible()
  await expect(fitness).not.toContainText('Complete')
  await page.getByRole('button',{name:'Larry Physical Fitness: 0%',exact:true}).click()
  await expect(page.getByRole('dialog',{name:'Score explanation'})).toContainText('Saved strength workout')
  await page.getByRole('button',{name:'Close score explanation'}).click()
  await page.getByRole('button',{name:'Larry Finance & Stewardship'}).click()
  const drilldown=page.getByRole('dialog',{name:'Score explanation'})
  await expect(drilldown).toContainText('Finance review')
  await expect(drilldown).toContainText('1 of 2 activities')
  await expect(drilldown).toContainText(/planned|incomplete|not completed/i)
  await expect(drilldown).toContainText('Daily finance review')
  await expect(drilldown).toContainText('Weekly finance review')
})

test('Today and daily alignments show current and daypart weather',async({page})=>{
  const todayWeather=page.getByLabel('Weather for Johns Creek, GA')
  await expect(todayWeather).toContainText('Current conditions')
  await expect(todayWeather).toContainText('74°')
  await expect(todayWeather).toContainText('Morning')
  await expect(todayWeather).toContainText('Afternoon')
  await expect(todayWeather).toContainText('35% chance')
  await openTodayDetails(page);await page.getByRole('button',{name:"Edit today’s plan"}).click()
  await expect(page.getByRole('heading',{name:"Today’s Alignment"})).toBeVisible()
  await expect(page.getByLabel('Weather for Johns Creek, GA')).toContainText('Current conditions')
  await page.getByRole('button',{name:'Save Local Draft & Exit'}).click()
  await openTodayDetails(page);await page.getByRole('button',{name:"Edit tomorrow’s plan"}).click()
  await expect(page.getByRole('heading',{name:'Next-Day Alignment'})).toBeVisible()
  await expect(page.getByLabel('Weather for Johns Creek, GA')).toContainText('Morning')
})

test('Today and Tomorrow alignment include Finance-style meeting capture and reviewed draft application',async({page})=>{
  for(const [button,heading,transcriptLabel] of [["Edit today’s plan","Today’s Alignment","Today’s Alignment transcript"],["Edit tomorrow’s plan","Next-Day Alignment","Tomorrow’s Alignment transcript"]]){
    await openTodayDetails(page);await page.getByRole('button',{name:button}).click()
    await expect(page.getByRole('heading',{name:heading})).toBeVisible()
    const capture=page.getByLabel(/Alignment meeting capture$/)
    await expect(capture.getByRole('button',{name:'Start Meeting'})).toBeVisible()
    await capture.getByLabel(transcriptLabel).fill('Javin will join fitness. Lunch is Alignment meeting lunch. Set nine thousand steps.')
    await capture.getByRole('button',{name:'Analyze with Brevity'}).click()
    await expect(capture).toContainText('The household aligned meals and fitness.')
    await capture.getByRole('button',{name:'Apply Suggestions to Draft'}).click()
    const steps=page.getByRole('navigation',{name:'Alignment progress'})
    await steps.getByRole('button',{name:'Health & Nutrition'}).click()
    await expect(page.getByLabel('Lunch',{exact:true})).toHaveValue('Alignment meeting lunch')
    await steps.getByRole('button',{name:'Ministry & Fellowship'}).click()
    await expect(page.getByRole('button',{name:'Review & Complete Alignment'})).toBeVisible()
    await page.getByRole('button',{name:'Save Local Draft & Exit'}).click()
  }
})

test('Today groups unresolved household priorities under the attention question',async({page})=>{
  await page.getByRole('button',{name:'Household',exact:true}).click()
  const panel=page.getByRole('region',{name:'Needs your attention',exact:true})
  await expect(panel.getByRole('heading',{name:'What needs my attention?'})).toBeVisible()
  const more=panel.locator('details > summary').filter({hasText:'More decisions and blockers'})
  if(await more.count())await more.click()
  for(let index=1;index<=4;index+=1)await expect(panel.getByText(`Household attention item ${index}`,{exact:true})).toBeVisible()
})

test('Today last three pillars remain visible and show daily details',async({page})=>{
  const education=page.locator('[data-pillar="education"]'),finance=page.locator('[data-pillar="finance"]'),ministry=page.locator('[data-pillar="ministry"]')
  await expect(education).toBeVisible();await expect(finance).toBeVisible();await expect(ministry).toBeVisible()
  await expect(education).toContainText('No Think Tank topic recorded for this day.')
  await education.getByText('Isaiah’s learning plan',{exact:true}).click()
  await expect(education).toContainText('20 min reading')
  await expect(finance).toContainText('Operating');await expect(finance).toContainText('Savings')
  await expect(finance).toContainText('Bills due today');await expect(finance).toContainText('Income expected today')
  await expect(ministry).toContainText('No content creation tasks or events recorded for this day.')
})
test('Meal Library finds ingredients and month view shows every selected day',async({page})=>{
  const steak={id:'breakfast-steak-eggs',mealType:'breakfast',name:'Morning skillet',description:'A savory breakfast',ingredients:['6 oz steak','2 eggs'],prepMinutes:15,totalMinutes:20,serving:'1 plate',macros:{calories:520,proteinGrams:42,carbohydrateGrams:5,fatGrams:35}}
  await page.route('**/.netlify/functions/meal-plans?*',async route=>{
    const url=new URL(route.request().url())
    const response=mealPlanResponse()
    response.library.push(steak)
    if(url.searchParams.has('count')){
      const first=url.searchParams.get('startDate'),count=Number(url.searchParams.get('count'))
      response.startDate=first
      response.days=Array.from({length:count},(_,index)=>{
        const date=new Date(`${first}T12:00:00.000Z`);date.setUTCDate(date.getUTCDate()+index)
        return {...response.days[0],date:date.toISOString().slice(0,10)}
      })
    }
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(response)})
  })
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await page.getByRole('button',{name:'Meal Library'}).click()
  await page.getByRole('searchbox',{name:'Search Meal Library'}).fill('steak and eggs')
  await expect(page.locator('.meal-library-grid article')).toHaveCount(1)
  await expect(page.locator('.meal-library-grid')).toContainText('Morning skillet')
  await page.getByRole('searchbox',{name:'Search Meal Library'}).fill('salmon steak')
  await expect(page.getByText('No meals match')).toBeVisible()
  await page.getByRole('button',{name:'Month Plan'}).click()
  await page.getByLabel('Select month').fill('2028-02')
  await expect(page.locator('.meal-calendar-day')).toHaveCount(29)
  await expect(page.getByText('29 days · 87 planned meals')).toBeVisible()
  await expect(page.locator('.meal-calendar-day').last()).toContainText('Feb 29')
})

test('Meal Library calculates batch and per-serving nutrition from measured ingredients',async({page})=>{
  let polls=0
  await page.route('**/.netlify/functions/meal-nutrition-background',route=>route.fulfill({status:202,body:''}))
  await page.route('**/.netlify/functions/meal-nutrition-job-status?*',async route=>{
    polls++
    if(polls===1)return route.fulfill({status:504,body:'Gateway timeout'})
    if(polls===2)return route.fulfill({json:{state:'calculating'}})
    return route.fallback()
  })
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Rolling 7-Day Meal Plan'})).toBeVisible()
  await page.locator('.meal-planner-controls button').filter({hasText:'Meal Library'}).click()
  await page.locator('.meal-library-add').filter({hasText:'Add meal'}).click()
  const dialog=page.getByRole('dialog',{name:'Add a meal'})
  await dialog.getByLabel('Meal name').fill('Saturday Pancakes')
  await dialog.getByLabel(/Measured ingredients/).fill('2 cups Pearl Milling Company pancake mix\n1 cup water\n1 stick salted butter')
  await dialog.getByLabel('Prep time (minutes)').fill('5')
  await dialog.getByLabel('Cook time (minutes)').fill('15')
  await dialog.getByLabel('Batch yield').fill('12')
  await dialog.getByLabel('Yield unit').fill('pancakes')
  await dialog.locator('.meal-nutrition-action button').click()
  const preview=dialog.getByLabel('Calculated nutrition preview')
  await expect(preview).toContainText('Total batch',{timeout:15000})
  expect(polls).toBeGreaterThanOrEqual(3)
  await expect(dialog.getByLabel('Batch yield')).toHaveValue('12')
  await expect(preview).toContainText('2,010')
  await expect(preview).toContainText('Per 1 pancake')
  await expect(preview).toContainText('167.5')
  await expect(dialog.locator('footer button.is-primary')).toBeEnabled()
  await dialog.locator('footer button.is-primary').click()
  await expect(page.getByText(/Saturday Pancakes was added/)).toBeVisible()
  await expect(page.getByText('Saturday Pancakes',{exact:true})).toBeVisible()
  await expect(page.getByRole('img',{name:'Saturday Pancakes'})).toHaveAttribute('src',/.netlify\/functions\/meal-images/)
})

test('Meal Library imports a recipe website and calculates its per-serving nutrition',async({page})=>{
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Rolling 7-Day Meal Plan'})).toBeVisible()
  await page.locator('.meal-planner-controls button').filter({hasText:'Meal Library'}).click()
  await page.locator('.meal-library-add').filter({hasText:'Add meal'}).click()
  const dialog=page.getByRole('dialog',{name:'Add a meal'})
  await dialog.getByLabel('Recipe website URL').fill('https://recipes.example.com/pancakes')
  await dialog.locator('.meal-recipe-import-controls button').click()
  await expect(dialog.getByLabel('Meal name')).toHaveValue('Fluffy Golden Pancakes')
  await expect(dialog.getByLabel(/Measured ingredients/)).toHaveValue(/2 cups Pearl Milling Company/)
  await expect(dialog.getByLabel('Prep time (minutes)')).toHaveValue('5')
  await expect(dialog.getByLabel('Cook time (minutes)')).toHaveValue('15')
  await expect(dialog.getByLabel('Batch yield')).toHaveValue('12')
  await expect(dialog.getByLabel('Yield unit')).toHaveValue('pancakes')
  await expect(dialog.getByText('Meal image generated by Brevity')).toBeVisible()
  await expect(dialog.getByRole('status')).toContainText('Review the populated fields before saving.')
  const preview=dialog.getByLabel('Calculated nutrition preview')
  await expect(preview).toContainText('Total batch',{timeout:15000})
  await expect(dialog.getByLabel('Batch yield')).toHaveValue('12')
  await expect(preview).toContainText('Per 1 pancake')
  await expect(dialog.locator('footer button.is-primary')).toBeEnabled()
})

test('Meal Library reads distinct meals and printed macros from an uploaded image into an editable draft',async({page})=>{
  await page.route('**/.netlify/functions/meal-image-import',async route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({meals:[
    {name:'Grilled New York Strip Steak',ingredients:['New York strip steak','Green beans','Olive oil'],serving:'plate',macros:{calories:460,proteinGrams:54,carbohydrateGrams:21,fatGrams:20},warnings:[]},
    {name:'Beef Brisket',ingredients:['Brisket','Mashed potatoes'],serving:'plate',macros:{calories:520,proteinGrams:52,carbohydrateGrams:37,fatGrams:18},warnings:[]},
    {name:'Chicken Legs and Rice',ingredients:['Chicken legs','White rice'],serving:'plate',macros:{calories:430,proteinGrams:47,carbohydrateGrams:43,fatGrams:12},warnings:[]},
  ],warnings:[]})}))
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await page.getByRole('button',{name:'Meal Library'}).click()
  await page.locator('.meal-library-add').filter({hasText:'Add meal'}).click()
  const dialog=page.getByRole('dialog',{name:'Add a meal'})
  await dialog.getByLabel('Choose meal image').setInputFiles({name:'meal.png',mimeType:'image/png',buffer:await page.screenshot()})
  await expect(dialog.getByLabel('Meal name')).toHaveValue('Grilled New York Strip Steak')
  await expect(dialog.getByLabel('Calories')).toHaveValue('460')
  await dialog.getByLabel(/Choose a meal from the image/).selectOption('2')
  await expect(dialog.getByLabel('Meal name')).toHaveValue('Chicken Legs and Rice')
  await expect(dialog.getByLabel('Protein (g)')).toHaveValue('47')
  await expect(dialog.getByLabel('Prep time (minutes)')).toHaveValue('')
  await expect(dialog.locator('footer button.is-primary')).toBeDisabled()
  await dialog.getByLabel('Prep time (minutes)').fill('10')
  await dialog.getByLabel('Cook time (minutes)').fill('30')
  await expect(dialog.locator('footer button.is-primary')).toBeEnabled()
})

test('Meal Library bulk import reviews several images and saves selected meals in one request',async({page})=>{
  let reads=0, saved=null
  await page.route('**/.netlify/functions/meal-image-import',route=>{
    reads+=1
    const meals=reads===1?[
      {name:'Turkey scramble',mealType:'breakfast',ingredients:['Turkey','Egg whites'],serving:'1 plate',macros:{calories:305,proteinGrams:54,carbohydrateGrams:34,fatGrams:12},warnings:[]},
      {name:'Salmon broccoli',mealType:'lunch',ingredients:['Salmon','Broccoli'],serving:'1 plate',macros:{calories:492,proteinGrams:53,carbohydrateGrams:11,fatGrams:28},warnings:[]},
    ]:[
      {name:'Turkey scramble',mealType:'breakfast',ingredients:['Turkey','Egg whites'],serving:'1 plate',macros:{calories:305,proteinGrams:54,carbohydrateGrams:34,fatGrams:12},warnings:[]},
      {name:'Beef brisket',mealType:'dinner',ingredients:['Beef','Green beans'],serving:'1 plate',macros:{calories:490,proteinGrams:61,carbohydrateGrams:null,fatGrams:23},warnings:['Carbs illegible']},
    ]
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({meals,warnings:[]})})
  })
  await page.route('**/.netlify/functions/meal-plans',route=>{
    if(route.request().method()==='POST'){
      saved=route.request().postDataJSON()
      return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({meals:saved.meals.map((meal,index)=>({...meal,id:`new-${index}`}))})})
    }
    return route.continue()
  })
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await page.getByRole('button',{name:'Meal Library'}).click()
  await page.getByRole('button',{name:'Bulk import from images'}).click()
  const dialog=page.getByRole('dialog',{name:'Bulk import meals'})
  const image=await page.screenshot()
  await dialog.getByLabel('Choose up to 10 meal images').setInputFiles([{name:'menu-a.png',mimeType:'image/png',buffer:image},{name:'menu-b.png',mimeType:'image/png',buffer:image}])
  await expect(dialog.locator('.meal-bulk-row')).toHaveCount(4)
  await expect(dialog).toContainText('4 drafts found · 2 selected')
  await expect(dialog.getByText('Duplicate name for this meal type.')).toBeVisible()
  const brisket=dialog.locator('.meal-bulk-row').nth(3)
  await expect(brisket.getByLabel('Meal name')).toHaveValue('Beef brisket')
  await brisket.getByRole('checkbox',{name:'Add this meal'}).check()
  await expect(dialog.getByRole('button',{name:'Add 3 meals to library'})).toBeDisabled()
  await brisket.getByLabel('Carbs (g)').fill('10')
  await dialog.getByRole('button',{name:'Add 3 meals to library'}).click()
  await expect(dialog).not.toBeVisible()
  expect(saved.action).toBe('bulk-create')
  expect(saved.meals.map(meal=>meal.name)).toEqual(['Turkey scramble','Salmon broccoli','Beef brisket'])
  expect(saved.meals[2].macros.carbohydrateGrams).toBe(10)
  expect(saved.meals.every(meal=>meal.timingRecorded===false)).toBe(true)
})

test('Review change opens Action Mode for a custom meal replacement',async({page})=>{
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await page.evaluate(async()=>fetch('/.netlify/functions/meal-plans',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mealType:'breakfast',name:'Saturday Pancakes',description:'Golden pancakes',ingredients:['2 cups pancake mix'],prepMinutes:5,cookMinutes:15,totalMinutes:20,serving:'1 pancake',macros:{calories:168,proteinGrams:2,carbohydrateGrams:21,fatGrams:8}})}))
  await page.reload();await openTodayDetails(page)
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await page.locator('.meal-calendar-day').first().getByRole('button',{name:'Customize',exact:true}).first().click()
  const replace=page.getByRole('dialog',{name:'Customize this meal'})
  await replace.getByRole('combobox',{name:'Use a library meal',exact:true}).selectOption({label:'Saturday Pancakes'})
  await replace.getByLabel('Cooking instructions').fill('Cook pancakes through and serve.')
  await replace.getByRole('button',{name:'Calculate nutrition',exact:true}).click()
  await replace.getByRole('button',{name:'Review changes',exact:true}).click()
  const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(review).toBeVisible()
  await expect(review).toContainText('Saturday Pancakes')
  await expect(review.getByRole('button',{name:'Apply approved changes'})).toBeVisible()
})

test('Next-Day Alignment retains the active weekly sermon instead of asking for another upload',async({page})=>{
  await page.getByRole('button',{name:'Edit tomorrow’s plan'}).click()
  await expect(page.getByRole('heading',{name:'Active teaching'})).toBeVisible()
  await expect(page.getByText('Weekly Word',{exact:true}).first()).toBeVisible()
  await expect(page.getByRole('heading',{name:'Upload the Word that will govern the formation cycle'})).toHaveCount(0)
})

test('Household Operations exposes Schedule, Routines, Operations and Inventory without crashing',async({page},testInfo)=>{await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household Management',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Household Operations'}).click();for(const label of ['Schedule','Routines','Operations','Supplies & Inventory'])await expect(page.getByRole('button',{name:label,exact:true})).toBeVisible();await expect(page.locator('body')).not.toContainText('Something went wrong')})

test('authorized user starts an assigned household task through Action Mode',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Household Management',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Household Operations'}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Operations',exact:true}).click()
  await page.locator('.operations-filter-group').first().getByRole('button',{name:'All',exact:true}).click()
  const start=page.getByRole('button',{name:'Start task'}).first()
  await expect(start).toBeVisible()
  await start.click()
  await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toContainText('Start')
  await expect(page.getByText('local changes that are not durably synchronized')).toHaveCount(0)
})

test('assigned chore owner completes every checklist item before confirmation',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Household Management',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Household Operations'}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Operations',exact:true}).click()
  await expect(page.getByText('You can complete responsibilities assigned to you.')).toBeVisible()
  const task=page.locator('.maintenance-task').first()
  const checklist=task.locator('.maintenance-checklist input[type="checkbox"]')
  await expect(checklist.first()).toBeEnabled()
  const confirm=task.getByRole('button',{name:'Confirm complete'})
  await expect(confirm).toBeDisabled()
  for(let index=0;index<await checklist.count();index+=1)await checklist.nth(index).check()
  await expect(task.getByText(/All checklist items are checked/)).toBeVisible()
  await expect(confirm).toBeEnabled()
  await confirm.click()
  const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(review).toContainText('Confirm completion')
  await expect(review).toContainText('Submit')
})

test('Household Operations can add and edit chore dates, times, owners, and details through Action Mode',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household Management',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Household Operations'}).click();await closeMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Operations',exact:true}).click()
  await page.getByRole('button',{name:'Add chore'}).click()
  const editor=page.getByRole('dialog',{name:'Add chore'})
  await editor.getByRole('textbox',{name:'Chore',exact:true}).fill('Clean pantry')
  await editor.getByLabel('Start time').fill('16:00');await editor.getByLabel('End time').fill('17:00')
  await editor.getByLabel(/Description/).fill('Discard expired items\nWipe shelves')
  await editor.getByRole('button',{name:'Review change'}).click()
  await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toContainText('Add household chore')
  await page.getByRole('button',{name:'Close confirmation'}).click()
  await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
  await page.locator('.operations-filter-group').first().getByRole('button',{name:'All',exact:true}).click()
  await page.getByRole('button',{name:'Edit details'}).first().click()
  const edit=page.getByRole('dialog',{name:'Edit chore'})
  await expect(edit.getByLabel('Date')).toHaveValue(/\d{4}-\d{2}-\d{2}/)
  await expect(edit.getByRole('checkbox',{name:'Larry',exact:true})).toBeVisible()
  await expect(edit.getByRole('button',{name:'Review deletion'})).toBeVisible()
})

test('Project review repairs stale local synchronization metadata before opening Action Mode',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Household Management',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Projects'}).click()
  await closeMenuIfMobile(page,testInfo)
  await expect(page.getByText('Kitchen refresh',{exact:true})).toBeVisible()
  await page.getByTitle('Edit through Action Mode').click()
  const editor=page.locator('.hq-modal-card')
  await expect(editor).toContainText('Edit Item')
  await editor.locator('input').first().fill('Kitchen completion')
  await page.evaluate(()=>localStorage.setItem('brevity_shared_state_meta_v1',JSON.stringify({homehq_items_v1:{version:4,hash:'stale-browser-hash'}})))
  await editor.getByRole('button',{name:'Review in Action Mode'}).click()
  await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toContainText('Kitchen completion')
  await expect(page.getByText('local changes that are not durably synchronized')).toHaveCount(0)
})

test('Finance primary workspaces open without a fatal error',async({page},testInfo)=>{await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();for(const label of ['Dashboard','Meetings','Transactions','Cash Forecast','Accounts','Budget','Accounting','Reporting']){await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button',{name:label,exact:true}).click();await expect(page.locator('body')).not.toContainText('Something went wrong');await expect(page.locator('body')).not.toContainText('Application error')}})

test('Cash Forecast FIN-001 packets populate all five meetings and export the selected report',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Meetings',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  const packet=page.getByRole('region',{name:'Prepared FIN-001 meeting packet'})
  await expect(packet).toBeVisible()
  for(const [label,duration] of [['Daily','7–10 minutes'],['Weekly','20–30 minutes'],['Monthly','45–60 minutes'],['Quarterly','75–90 minutes'],['Annual','2.5–3 hours']]){
    await page.locator('.fm-tabs').getByRole('button',{name:label,exact:true}).click()
    await expect(packet.getByRole('heading',{name:`${label} meeting packet`})).toBeVisible()
    await expect(packet).toContainText(duration)
  }
  await page.locator('.fm-tabs').getByRole('button',{name:'Daily',exact:true}).click()
  await packet.getByLabel('Report period').selectOption('current')
  await expect(packet.locator('.fm-packet-summary')).toContainText('Scheduled cash scenario')
  await packet.getByText('Cash position, posted activity and pending transactions',{exact:true}).click()
  await expect(packet.getByRole('table',{name:'Pending transactions (USD)'})).toContainText('Gas station authorization')
  await expect(packet.getByRole('table',{name:'Posted period activity (USD)'})).toContainText('$25')
  await packet.getByText('Standing payables and forecasted obligations',{exact:true}).click()
  await expect(packet.getByRole('table',{name:'Scheduled obligations (USD)'})).toContainText('Planned groceries')
  await packet.locator('.fm-export-menu > summary').click()
  const download=page.waitForEvent('download')
  await packet.getByRole('button',{name:'Download packet',exact:true}).click()
  expect((await download).suggestedFilename()).toContain('Jenkins-Seay-daily-')
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2)
  expect(overflow).toBe(false)
  await page.screenshot({path:testInfo.outputPath('hfos-packet.png'),fullPage:true})
})

test('Cash Forecast renders canonical AI figures and guidance together despite browser freshness differences',async({page},testInfo)=>{
  const {buildMeetingPacket}=await import('../src/finance/meetingPackets.js')
  const {effectiveMeetingPacket}=await import('../src/finance/meetingPacketIntelligence.js')
  await page.route('**/.netlify/functions/finance-meeting-packet',async route=>{
    const request=route.request().postDataJSON()
    const accounts=request.accountIds.map(id=>({id,name:'Synchronized account',type:'checking',balance:777,plaidAccountId:`bank-${id}`}))
    const source=buildMeetingPacket({...request,accounts,now:new Date(),transactionFreshnessStatus:'cached'})
    const packet=effectiveMeetingPacket(source,{}, {summary:'Server synchronized AI guidance',direction:'Review synchronized obligations.',mode:'AI analysis'})
    await route.fulfill({json:{packet,analysisState:'ready',notice:''}})
  })
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Meetings',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.locator('.fm-tabs').getByRole('button',{name:'Daily',exact:true}).click()
  const packet=page.getByRole('region',{name:'Prepared FIN-001 meeting packet'})
  await packet.getByText('Brevity analysis & report adjustments',{exact:true}).click()
  await expect(packet).toContainText('Server synchronized AI guidance')
  await expect(packet.locator('.fm-packet-summary')).toContainText('$777')
  await expect(packet).toContainText('Prepared from synchronized household records.')
  await packet.getByRole('button',{name:'Edit report, insights or numbers'}).click()
  await packet.getByLabel('Report field',{exact:true}).selectOption('cashBalance')
  await expect(packet.getByLabel('Reported value',{exact:true})).toHaveValue('777')
})

test('Cash Forecast automatic analysis allows reviewing reported zero and insight edits without data preparation',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Meetings',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  const packet=page.getByRole('region',{name:'Prepared FIN-001 meeting packet'})
  await packet.getByText('Brevity analysis & report adjustments',{exact:true}).click()
  const analysis=packet.getByRole('region',{name:'Automatic financial analysis'})
  await expect(analysis).toContainText('Recommended direction')
  await expect(analysis).toContainText('Owner: Larry')
  await analysis.getByRole('button',{name:'Edit report, insights or numbers'}).click()
  await analysis.getByLabel('Report field',{exact:true}).selectOption('analysis/insights')
  await expect(analysis.getByLabel('Reported value',{exact:true})).not.toBeEmpty()
  await analysis.getByLabel('Report field',{exact:true}).selectOption('cashBalance')
  await analysis.getByLabel('Reported value',{exact:true}).fill('0')
  await analysis.getByLabel('Apply edit to').selectOption('cadence')
  const request=page.waitForRequest(r=>r.url().includes('brevity-assistant-actions?action=prepare-direct'))
  await analysis.getByRole('button',{name:'Review edit',exact:true}).click()
  const input=(await request).postDataJSON(),edit=JSON.parse(input.operation.payload.commandJson)
  expect(input.operation.type).toBe('meeting.packet.edit')
  expect(edit.value).toBe(0)
  expect(edit.scope).toBe('cadence')
  const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(review).toContainText('cashBalance')
  await expect(review).toContainText('This meeting cadence going forward')
  await expect(review).toContainText('reported value')
  await expect(review).not.toContainText('calendar action')
  await page.screenshot({path:testInfo.outputPath('hfos-report-edit.png'),fullPage:true})
})

test('Projected Expenses includes one-time calendar obligations in the selected timeframe',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Dashboard',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  const panel=page.getByRole('region',{name:'Monthly cash flow outlook'})
  await expect(panel.getByLabel('Cash flow view')).toHaveValue('outlook')
  await panel.getByRole('button',{name:'View expected full-month expenses details',exact:true}).click()
  await expect(panel.getByRole('cell',{name:'Planned groceries',exact:true})).toBeVisible()
  await expect(panel.getByRole('cell',{name:'-$40.00',exact:true})).toBeVisible()
})

test('Transactions keep account and timeframe scope visible with filtered totals',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Transactions',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByLabel('Select financial timeframe').selectOption('this-month')
  await expect(page.getByLabel('Current Finance scope: This Month · Operating Account')).toBeVisible()
  await expect(page.getByRole('button',{name:'Bank transactions',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(page.getByRole('button',{name:'Posted only',exact:true})).toHaveAttribute('aria-pressed','false')
  await page.getByLabel('Filter by category').selectOption('Uncategorized')
  await expect(page.getByLabel('Filter by category')).toHaveValue('Uncategorized')
  for(const sort of ['amount','vendor','description','date']){
    await page.getByLabel('Sort bank transactions by').selectOption(sort)
    await expect(page.getByLabel('Sort bank transactions by')).toHaveValue(sort)
  }
  await page.getByRole('button',{name:'Posted only',exact:true}).click()
  await expect(page.getByRole('button',{name:'Posted only',exact:true})).toHaveAttribute('aria-pressed','true')
  await page.getByRole('button',{name:'Scheduled activity',exact:true}).click()
  await expect(page.getByText(/scheduled transactions · This Month · Operating Account$/)).toBeVisible()
})

test('posted transaction categorization rules are discoverable and preview exact bank matches',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Transactions',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Posted only',exact:true}).click()
  await page.getByRole('button',{name:'Manage rules'}).click()
  const dialog=page.getByRole('dialog',{name:'Categorization rules'})
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Match text').fill('Market')
  await dialog.getByLabel('Apply category').fill('Groceries')
  await expect(dialog).toContainText('1 posted sample found.')
  await expect(dialog).toContainText('Neighborhood Market')
  await expect(dialog.getByRole('option',{name:'Operating Account'})).toHaveCount(1)
  await expect(dialog.getByRole('button',{name:'Review new rule'})).toBeEnabled()
})

test('changing a posted transaction category offers a prefilled rule with past-match control',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Transactions',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Posted only',exact:true}).click()
  await page.getByText('Neighborhood Market',{exact:true}).click()
  const category=page.getByRole('combobox',{name:'Transaction category'})
  await category.fill('Groceries')
  await category.blur()
  await expect(page.getByText('Save this category change as a rule?')).toBeVisible()
  await page.getByRole('button',{name:'Yes, set up rule'}).click()
  const dialog=page.getByRole('dialog',{name:'Categorization rules'})
  await expect(dialog.getByLabel('Match text')).toHaveValue('Neighborhood Market')
  await expect(dialog.getByLabel('Apply category')).toHaveValue('Groceries')
  const pastMatches=dialog.getByRole('checkbox',{name:/Apply this rule to all past matching transactions/})
  await expect(pastMatches).toBeChecked()
  await pastMatches.check()
  await dialog.getByRole('button',{name:'Review new rule'}).click()
  await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
  await expect(page.getByRole('heading',{name:/Automatically categorize matching past and future Neighborhood Market transactions as Groceries/})).toBeVisible()
})

test('Finance applies posted bank activity to debt with reviewed interest and principal',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Transactions',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Posted only',exact:true}).click()
  await page.getByText('Mortgage payment',{exact:true}).click()
  await page.getByLabel('Debt account').selectOption('mortgage')
  await page.getByLabel('Escrow fees or other non-principal amount').fill('900')
  await page.getByLabel('Save as a debt payment rule').check()
  await page.getByLabel('Debt rule match text').fill('MONTHLY MORTGAGE')
  const preview=page.getByLabel('Debt payment allocation preview')
  await expect(preview).toContainText('Interest $1500.00')
  await expect(preview).toContainText('Principal $600.00')
  await expect(preview).toContainText('New balance $299,400.00')
  await expect(preview).toContainText('Amortized APR')
  await page.getByRole('button',{name:'Review debt payment'}).click()
  const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(review).toContainText('Apply the posted')
  await expect(review).toContainText('reduce only principal')
  await expect(review).toContainText('Save a future-payment rule matching “MONTHLY MORTGAGE”')
  await expect(review).toContainText('never moves money')
})

test('Scenario Modeling edits descriptions, income rows, and recurring-expense totals through Action Mode',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Scenario Modeling',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.locator('.scenario-legacy > summary').click()
  await expect(page.getByRole('heading',{name:'Cashflow Scenarios',exact:true})).toBeVisible()

  await page.getByLabel('Income 1 description draft').fill('LS Primary Salary')
  await page.getByRole('button',{name:'Review changes to LS Primary Salary'}).click()
  let review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(review).toContainText('Update reviewed forecast assumptions for “LS Genesco Inc.”')
  await review.getByRole('button',{name:'Cancel'}).click()
  await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)

  await page.getByRole('button',{name:'Add income source'}).click()
  const newRow=page.locator('.scenario-table tbody tr').last()
  await newRow.getByPlaceholder('Income source name').fill('Consulting Income')
  await newRow.getByLabel('Consulting Income monthly net draft').fill('5000')
  await newRow.getByLabel('Consulting Income annual gross draft').fill('80000')
  await expect(newRow.getByLabel('Consulting Income calculated income share')).toHaveText('37.98%')
  await expect(page.locator('.scenario-summary').first()).toContainText('$13,164.00')
  await newRow.getByLabel('Consulting Income annual gross draft').fill('160000')
  await expect(newRow.getByLabel('Consulting Income monthly net draft')).toHaveValue('10000')
  await expect(page.locator('.scenario-summary').first()).toContainText('$18,164.00')
  await newRow.getByRole('button',{name:'Review addition of Consulting Income'}).click()
  review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(review).toContainText('Add “Consulting Income” to “Current” after review.')
  await review.getByRole('button',{name:'Cancel'}).click()
  await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)

  await page.getByRole('button',{name:'Review removal of LS Primary Salary'}).click()
  review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(review).toContainText('Remove “LS Genesco Inc.” from “Current” after review.')
  await review.getByRole('button',{name:'Cancel'}).click()
  await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)

  await page.getByLabel('Monthly recurring expense total draft').fill('22000')
  await page.getByRole('button',{name:'Review expense total'}).click()
  review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(review).toContainText('Use $22,000.00 as the reviewed monthly recurring-expense total.')
})

test('Finance workspaces fit phone and tablet viewports without overlapping filters',async({page},testInfo)=>{
  test.skip(testInfo.project.name==='desktop-chromium','responsive contract')
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  for(const label of ['Dashboard','Meetings','Transactions','Cash Forecast','Accounts','Budget','Accounting','Reporting']){
    await openMenuIfMobile(page,testInfo)
    await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button',{name:label,exact:true}).click()
    await expect.poll(()=>page.locator('.app-main').evaluate(element=>element.scrollWidth-element.clientWidth),`${label} workspace should not overflow .app-main`).toBeLessThanOrEqual(1)
  }
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Transactions',exact:true}).click()
  const controls=page.locator('.transaction-list-controls > *')
  const boxes=await controls.evaluateAll(elements=>elements.map(element=>{
    const rect=element.getBoundingClientRect()
    return{left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom}
  }))
  for(let left=0;left<boxes.length;left+=1){
    for(let right=left+1;right<boxes.length;right+=1){
      const a=boxes[left],b=boxes[right]
      const overlapX=Math.min(a.right,b.right)-Math.max(a.left,b.left)
      const overlapY=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
      expect(overlapX>1&&overlapY>1,`transaction controls ${left} and ${right} overlap`).toBe(false)
    }
  }
})

test('iPhone Cash Forecast keeps Finance context visible without covering its monthly plan',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='iphone','iPhone Cash Forecast contract')
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)

  await expect(page.getByRole('heading',{name:'Cash Forecast',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:/^(Show|Hide) bank activity for /})).toBeVisible()
  await expect(page.getByText('Dates / Timeframe',{exact:true})).toHaveCount(0)
  await expect(page.locator('.finance-calendar-mobile-agenda')).toContainText('Scheduled')
  await expect(page.locator('.finance-calendar-mobile-agenda')).toContainText(/(?:Balance from posted activity|Current bank balance|Last saved bank balance|Forecast balance)/)
  await page.getByRole('button',{name:/^(Show|Hide) bank activity for /}).click()
  const agenda=page.locator('.finance-calendar-mobile-agenda')
  await expect(agenda).toContainText('Bank activity')
  await expect(agenda).toContainText('Posted · Transfer · PAYMENT TO CAPITAL ONE')
  await expect(agenda).toContainText('Pending · Gas station authorization')
  await expect(agenda).toContainText(/Pending authorizations\s*−\$30\.00\s*· excluded from posted movement/)
  await expect(agenda).toContainText(/Posted movement\s*−\$100\.00/)
  await agenda.locator(':scope > [role="button"]').filter({hasText:'PAYMENT TO CAPITAL ONE'}).click()
  await expect(page.getByText(/Transfer · included in bank balance movement, excluded from income and expense totals/)).toBeVisible()
  await page.getByRole('button',{name:'Next financial calendar month'}).click()
  await expect(agenda.locator(':scope > [role="button"].is-selected')).toHaveCount(0)
  await expect(page.locator('.finance-calendar-day-header')).toHaveCount(0)

  const main=page.locator('.app-main')
  await main.evaluate(element=>{element.scrollTop=0})
  const beforeScroll=await page.evaluate(()=>{
    const account=document.querySelector('.finance-account-filter')
    const history=document.querySelector('.app-context-navigation')
    const accountBox=account?.getBoundingClientRect()
    const historyBox=history?.getBoundingClientRect()
    return{
      accountTop:accountBox?.top??-1,
      historyBottom:historyBox?.bottom??-1,
    }
  })
  await main.evaluate(element=>{element.scrollTop=Math.min(800,element.scrollHeight-element.clientHeight)})
  await expect.poll(()=>main.evaluate(element=>element.scrollTop)).toBeGreaterThan(100)

  const layout=await page.evaluate(()=>{
    const account=document.querySelector('.finance-account-filter')
    const intro=document.querySelector('.finance-calendar-intro')
    const root=document.querySelector('.finance-root')
    const history=document.querySelector('.app-context-navigation')
    const accountBox=account?.getBoundingClientRect()
    const introBox=intro?.getBoundingClientRect()
    const historyBox=history?.getBoundingClientRect()
    return{
      accountPosition:account?getComputedStyle(account).position:'missing',
      accountTop:accountBox?.top??-1,
      historyBottom:historyBox?.bottom??-1,
      rootOverflow:root?getComputedStyle(root).overflowY:'missing',
      overlaps:Boolean(accountBox&&introBox&&Math.min(accountBox.bottom,introBox.bottom)-Math.max(accountBox.top,introBox.top)>1),
    }
  })
  expect(layout.accountPosition).toBe('relative')
  expect(layout.accountTop).toBeLessThan(beforeScroll.accountTop-100)
  expect(layout.rootOverflow).toBe('visible')
  expect(layout.overlaps).toBe(false)
})

test('iPhone account-link repair turns an unmatched balance warning into a compatible reviewed choice',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='iphone','iPhone account-link repair contract')
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Dashboard',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.locator('.bank-update-menu > summary').click();await page.getByRole('button',{name:'Request live bank update'}).click()
  const warning=page.getByRole('alert')
  await expect(warning).toContainText('returned bank accounts are available for reviewed linkage')
  await warning.getByRole('button',{name:'Review account links'}).click()
  const selector=page.getByRole('combobox',{name:'Bank source for Operating Account'})
  await expect(selector).toBeVisible()
  await selector.selectOption({label:'Pinnacle · Personal Checking ••••0607'})
  await expect(page.getByRole('button',{name:'Review link'})).toBeEnabled()
  await expect.poll(()=>page.locator('.app-main').evaluate(element=>element.scrollWidth-element.clientWidth)).toBeLessThanOrEqual(1)
})

test('iPad already-linked accounts ignore additional institution accounts without a false partial warning',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='tablet','iPad already-linked account contract')
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Dashboard',exact:true}).click()
  await page.locator('.bank-update-menu > summary').click();await page.getByRole('button',{name:'Request live bank update'}).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('status').filter({hasText:'The latest available transactions were checked.'})).toBeVisible()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button',{name:'Accounts',exact:true}).click()
  await expect(page.getByRole('note')).toContainText('All 3 Brevity accounts are linked to verified bank sources. No action is required.')
  await expect(page.getByRole('button',{name:'Linked'})).toHaveCount(3)
  await expect(page.getByRole('button',{name:'Review link'})).toHaveCount(0)
})

test('Family Calendar opens as the single shared calendar surface',async({page},testInfo)=>{await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household Management',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Family Calendar'}).click();await expect(page.locator('body')).not.toContainText('My Planner');await expect(page.locator('body')).not.toContainText('Something went wrong')})

test('iPad landscape Family Calendar keeps all seven columns inside its content lane',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='tablet-landscape','iPad landscape layout contract')
  await page.getByRole('button',{name:'Household Management',exact:true}).click()
  await page.getByRole('button',{name:'Family Calendar'}).click()
  await page.getByRole('button',{name:'Month',exact:true}).click()
  const scroll=page.locator('.family-calendar-scroll')
  await expect(scroll).toBeVisible()
  const dimensions=await scroll.evaluate(element=>({clientWidth:element.clientWidth,scrollWidth:element.scrollWidth}))
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth+1)
  await expect(page.locator('.family-calendar-weekday')).toHaveCount(7)
})

test('Settings remains operational when optional integration payloads are empty',async({page},testInfo)=>{await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Settings'}).click();await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeVisible();await expect(page.locator('body')).not.toContainText('Recovery Mode');await expect(page.locator('body')).not.toContainText('Cannot read properties of undefined')})

test('iPhone alignment keeps Next Pillar above fixed bottom navigation',async({page},testInfo)=>{test.skip(testInfo.project.name!=='iphone','iPhone layout contract');await openTodayDetails(page);await page.getByRole('button',{name:/Edit today’s plan/}).click();const next=page.getByRole('button',{name:'Next Pillar'}),bottomNav=page.locator('.mobile-app-nav'),main=page.locator('.app-main');await expect(next).toBeVisible();await expect(bottomNav).toBeVisible();await main.evaluate(element=>{element.scrollTop=element.scrollHeight});await expect.poll(async()=>{const nextBox=await next.boundingBox(),navBox=await bottomNav.boundingBox();return nextBox&&navBox?Math.round(navBox.y-(nextBox.y+nextBox.height)):-999},{timeout:5000}).toBeGreaterThanOrEqual(0)})

test('saved task opens its exact dated record after reload and detects Undo',async({page})=>{
  await mockBackend(page)
  const task={id:'saved-task-1',date:'2026-10-02',title:'Inspect garage',owner:'Larry',status:'pending',notes:'Check the hinge'}
  let removed=false
  await page.route('**/.netlify/functions/brevity-conversation',route=>route.fulfill({json:{version:1,messages:[{role:'assistant',content:'Saved task for October 2. This task was not added to the calendar.',taskLinks:[task]}]}}))
  await page.route('**/.netlify/functions/household-data?*',route=>{
    const date=new URL(route.request().url()).searchParams.get('date')
    return route.fulfill({json:{plan:{...plan(date),assignments:date===task.date&&!removed?[task]:[]}}})
  })
  await page.goto('/?view=today')
  await page.reload();await openTodayDetails(page)
  await page.getByRole('button',{name:'Open Brevity Assistant',exact:true}).click()
  await page.getByRole('button',{name:'Open task: Inspect garage',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Saved task',exact:true})
  await expect(dialog.getByRole('heading',{name:'Inspect garage'})).toBeVisible()
  await expect(dialog.getByText('Check the hinge',{exact:true})).toBeVisible()
  await expect(dialog.getByText('2026-10-02',{exact:true})).toBeVisible()
  await dialog.getByRole('button',{name:'Close saved task'}).click()
  removed=true
  await page.getByRole('button',{name:'Open task: Inspect garage',exact:true}).click()
  await expect(dialog.getByText('This task is no longer in the daily plan. It may have been undone or removed.')).toBeVisible()
})


test('Household Intelligence dashboard withholds scores when evidence is unavailable and retries',async({page},testInfo)=>{
  let failed=true
  await page.route('**/.netlify/functions/household-performance-evidence?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({dailyPlans:[],reportedActivities:[],unavailable:failed?[{date:dateKey(),source:'daily-plan'}]:[]})}))
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Household Management',exact:true}).click()
  await page.getByRole('button',{name:'Household Intelligence',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await expect(page.getByRole('alert')).toContainText('Scores are withheld')
  await expect(page.locator('.hpi-pillars')).toHaveCount(0)
  failed=false
  await page.getByRole('button',{name:'Retry evidence'}).click()
  await expect(page.getByRole('heading',{name:'Pillar Balance'})).toBeVisible()
})

test('Apple Health privacy choices require review and keep unknown totals explicit',async({page},testInfo)=>{
  let writes=[]
  let health={member:'Larry',version:1,consentRevision:1,connection:{deviceId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',enabled:true,steps:true,workouts:true,assistantAccess:false,shareSteps:false,shareWorkouts:false,stepGoal:12000},today:{date:dateKey(),steps:8500,workoutCount:null,workoutMinutes:null},days:[],audit:[],source:'Apple Health via Brevity iPhone',timeZone:'America/New_York',lastSyncAt:null,stale:true}
  await page.route('**/.netlify/functions/member-health**',async route=>{
    const action=new URL(route.request().url()).searchParams.get('action')
    if(route.request().method()==='POST'){const body=route.request().postDataJSON();writes.push(body);health={...health,version:health.version+1,connection:Object.fromEntries(Object.entries(body).filter(([key])=>!['confirmed','expectedVersion'].includes(key)))}}
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(action==='household'?{summaries:[],unavailable:false}:health)})
  })
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Health & Nutrition',exact:true}).click()
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Health Connections',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await expect(page.getByRole('heading',{name:'Health Connections',exact:true})).toBeVisible()
  await expect(page.locator('.health-metrics')).toContainText('8,500')
  await expect(page.locator('.health-metrics')).toContainText('Unknown')
  await expect(page.getByLabel('Let Ask Brevity use these summaries')).not.toBeChecked()
  await page.getByLabel('Share daily step totals and goal with the household').check()
  expect(writes).toHaveLength(0)
  await page.getByRole('button',{name:'Review changes',exact:true}).click()
  const review=page.getByRole('dialog',{name:'Review health privacy changes'})
  await expect(review).toContainText('step totals shared')
  await review.getByRole('button',{name:'Cancel',exact:true}).click()
  expect(writes).toHaveLength(0)
  await expect(page.getByLabel('Share daily step totals and goal with the household')).not.toBeChecked()
  await page.getByLabel('Let Ask Brevity use these summaries').check()
  await page.getByRole('button',{name:'Review changes',exact:true}).click()
  await review.getByRole('button',{name:'Confirm health choices'}).click()
  await expect(review).toHaveCount(0)
  expect(writes).toHaveLength(1)
  expect(writes[0]).toMatchObject({confirmed:true,expectedVersion:1,assistantAccess:true,shareSteps:false,shareWorkouts:false})
  await page.getByRole('button',{name:'Disconnect iPhone'}).click()
  await expect(review).toContainText('cannot be undone')
  await review.getByRole('button',{name:'Cancel',exact:true}).click()
  expect(writes).toHaveLength(1)
})

test('Vendor directory reviews edits without exposing saved login secrets',async({page},testInfo)=>{
  const vendor={id:'vendor-fixture',name:'Fixture Insurance',address:'123 Sample Lane',phone:'555-0100',email:'billing@example.com',website:'https://example.com',paymentUrl:'https://example.com/pay',accessMembers:[],documents:[{blobId:'policy-fixture',fileName:'Policy.pdf',mimeType:'application/pdf',size:100}],loginBlobId:'login-fixture'}
  await mockBackend(page,{financeFixture:true})
  await page.route('**/.netlify/functions/finance-vendors**',async route=>{const action=new URL(route.request().url()).searchParams.get('action');if(action==='unlock')return route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'Your Brevity password is incorrect.'})});await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:3,isAdmin:true,vendors:[vendor],links:{}})})})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Vendors',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await expect(page.getByRole('heading',{name:'Vendors',exact:true})).toBeVisible()
  await page.getByRole('button',{name:/Fixture Insurance.*net posted spending/}).click()
  await expect(page.getByRole('link',{name:'Open bill payment website ↗'})).toHaveAttribute('href','https://example.com/pay')
  await expect(page.getByRole('link',{name:'Policy.pdf'})).toHaveAttribute('href',/finance-vendors\?action=download/)
  await expect(page.getByRole('button',{name:'Unlock saved login'})).toBeVisible()
  await expect(page.locator('.vendor-revealed')).toHaveCount(0)
  await page.getByRole('button',{name:'Edit vendor',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Vendor details'})
  await dialog.getByLabel('Phone',{exact:true}).fill('555-0199')
  await dialog.getByRole('button',{name:'Review vendor changes'}).click()
  await expect(page.locator('.brevity-action-review')).toContainText('555-0199')
  await expect(page.locator('.brevity-action-review')).not.toContainText('fixture-secret')
})

test('Vendor credentials are staged separately and reviews contain only an opaque reference',async({page},testInfo)=>{
  const prepared=[]
  const vendor={id:'vendor-fixture',name:'Fixture Utility',accessMembers:[],documents:[]}
  await page.route('**/.netlify/functions/finance-vendors**',async route=>{const action=new URL(route.request().url()).searchParams.get('action');await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(action==='stage-login'?{upload:{blobId:'encrypted-fixture'}}:{version:2,isAdmin:true,vendors:[vendor],links:{}})})})
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON())})
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Vendors',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:/Fixture Utility.*net posted spending/}).click()
  await page.getByRole('button',{name:'Add login / accounts'}).click()
  const dialog=page.getByRole('dialog',{name:'Protected vendor login'})
  await dialog.getByLabel('Username',{exact:true}).fill('fixture-user')
  await dialog.getByLabel('Password',{exact:true}).fill('fixture-secret')
  await dialog.getByLabel('Account numbers and labels',{exact:true}).fill('fixture-account')
  await dialog.getByRole('button',{name:'Encrypt and review'}).click()
  await expect(page.locator('.brevity-action-review')).toContainText('encrypted-fixture')
  expect(prepared).toHaveLength(1)
  expect(prepared[0].operation.payload).toEqual({blobId:'encrypted-fixture'})
  expect(JSON.stringify(prepared)).not.toMatch(/fixture-secret|fixture-user|fixture-account/)
  await expect(dialog).toHaveCount(0)
})

test('Vendor sorting and planned expense assignment preserve canonical record references',async({page},testInfo)=>{
  const vendors=[{id:'zeta',name:'Zeta Insurance',accessMembers:[],documents:[]},{id:'alpha',name:'Alpha Utility',accessMembers:[],documents:[]}],prepared=[]
  await mockBackend(page,{financeFixture:true})
  await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:3,isAdmin:true,vendors,links:{'posted:bank-grocery':'zeta','posted:bank-pending':'alpha'}})}))
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON())})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Vendors',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  const directory=page.getByRole('navigation',{name:'Vendor directory'})
  await page.getByLabel('Sort vendors').selectOption('desc')
  await expect(directory.getByRole('button').first()).toContainText('Zeta Insurance')
  await page.getByLabel('Sort vendors').selectOption('asc')
  await expect(directory.getByRole('button').first()).toContainText('Alpha Utility')
  await page.getByText(/^Link expenses to vendors/).click()
  await page.getByLabel('Expense assignment view').selectOption('planned')
  await page.getByRole('combobox',{name:'Vendor for Planned groceries',exact:true}).fill('Alpha')
  await page.getByRole('option',{name:/Alpha/}).click()
  await page.getByRole('button',{name:'Review link',exact:true}).click()
  await expect(page.locator('.brevity-action-review')).toContainText('Alpha Utility')
  expect(prepared).toHaveLength(1)
  expect(prepared[0].operation).toMatchObject({type:'recurring.update',targetId:'planned-grocery',payload:{vendorId:'alpha'}})
})

test('Vendor link from a project opens the canonical finance record',async({page},testInfo)=>{
  await mockBackend(page,{projectFixture:true})
  await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:1,isAdmin:true,vendors:[{id:'project-vendor',name:'Current Contractor Name',phone:'555-0123',accessMembers:[],documents:[]}],links:{}})}))
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household Management',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Projects',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Show Kitchen refresh details',exact:true}).click()
  await page.getByRole('button',{name:'Vendor: Current Contractor Name',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Vendors',exact:true})).toBeVisible()
  await expect(page.getByRole('heading',{name:'Current Contractor Name',exact:true})).toBeVisible()
  await expect(page.getByText('555-0123',{exact:true})).toBeVisible()
})

test('Family Calendar opens the exact authoritative project and preserves unrelated matching appointments',async({page},testInfo)=>{
  await mockBackend(page,{projectFixture:true})
  const records=projectRecords(),projects=JSON.parse(records.homehq_items_v1.value)
  projects[0]={...projects[0],startDate:dateKey(),due:dateKey(),pushToFamilyCalendar:true}
  records.homehq_items_v1.value=JSON.stringify(projects)
  await page.route('**/.netlify/functions/household-state**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({records,serverTime:new Date().toISOString()})}))
  await page.route('**/.netlify/functions/icloud-calendar**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({events:[{id:'separate-apple-id',source:'icloud',title:'Kitchen refresh',date:dateKey(),allDay:true,owner:'Larry'}],connected:true})}))
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household Management',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Family Calendar',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  if(testInfo.project.name!=='iphone')await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await page.getByRole('group',{name:'Calendars to show'}).getByRole('button',{name:'All',exact:true}).click()
  const agenda=page.locator('.family-calendar-mobile-agenda')
  await expect(agenda.getByText('Kitchen refresh',{exact:true})).toHaveCount(2)
  await agenda.getByRole('button',{name:'Open project Kitchen refresh',exact:true}).click()
  await expect(page.getByRole('button',{name:'Hide Kitchen refresh details',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Edit project Kitchen refresh',exact:true}).click()
  await expect(page.getByText('Show project on Family Calendar',{exact:true})).toBeVisible()
  const checkbox=page.locator('.hq-modal-card input[type="checkbox"]').first()
  await expect(checkbox).toBeChecked()
  const prepared=[]
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON())})
  await checkbox.uncheck()
  await page.getByRole('button',{name:'Review in Action Mode',exact:true}).click()
  await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
  expect(prepared).toHaveLength(1)
  expect(prepared[0].operation).toMatchObject({type:'project.update',targetId:'kitchen-1',payload:{pushToFamilyCalendar:false}})
})

test('Automatic project imagery queues once, permits scheduling, and replaces the placeholder after retry',async({page},testInfo)=>{
  await mockBackend(page,{projectFixture:true})
  const records=projectRecords(),projects=JSON.parse(records.homehq_items_v1.value)
  projects[0]={...projects[0],autoImageEnabled:true,createdBy:'Larry'}
  records.homehq_items_v1.value=JSON.stringify(projects)
  await page.route('**/.netlify/functions/household-state**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({records})}))
  let state='pending',queued=0
  await page.route('**/.netlify/functions/project-images**',route=>{
    if(route.request().method()==='POST'){
      const body=route.request().postDataJSON()
      expect(body.projectId).toBe('kitchen-1')
      queued++
      state=body.retry?'ready':'generating'
    }
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({state,sourceKey:projectImageSourceKey(projects[0]),image:'/project-images/painted-doors.webp'})})
  })
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household Management',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Projects',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await expect(page.getByText('Generating project image…',{exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Add to calendar: Kitchen refresh',exact:true})).toBeEnabled()
  expect(queued).toBe(1)
  state='error'
  await page.getByRole('button',{name:'Retry image for Kitchen refresh',exact:true}).click()
  await expect(page.locator('img[src="/project-images/painted-doors.webp"]')).toBeVisible()
  await expect(page.locator('.hq-project-image-progress')).toHaveCount(0)
  expect(queued).toBe(2)
})

test('Project scheduling validates times and reviews the exact existing item without model generation',async({page},testInfo)=>{
  await mockBackend(page,{projectFixture:true})
  const prepared=[]
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON())})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household Management',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Projects',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Add to calendar: Kitchen refresh',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Add to calendar',exact:true})
  await dialog.getByLabel('Start date',{exact:true}).fill(dateKey())
  await dialog.getByLabel('End date',{exact:true}).fill(dateKey())
  await dialog.getByLabel('All day',{exact:true}).uncheck()
  await dialog.getByLabel('Start time',{exact:true}).fill('09:00')
  await dialog.getByLabel('End time',{exact:true}).fill('08:00')
  await dialog.getByRole('button',{name:'Review schedule',exact:true}).click()
  await expect(dialog.getByRole('alert')).toContainText('end after the start')
  expect(prepared).toHaveLength(0)
  await dialog.getByLabel('End time',{exact:true}).fill('10:00')
  await dialog.getByRole('button',{name:'Review schedule',exact:true}).click()
  await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
  expect(prepared).toHaveLength(1)
  expect(prepared[0].operation).toMatchObject({type:'project.update',targetId:'kitchen-1',payload:{date:dateKey(),endDate:dateKey(),allDay:false,startTime:'09:00',endTime:'10:00',pushToFamilyCalendar:true}})
})

test('Project Apple publication prepares an exact source review without writing the calendar',async({page},testInfo)=>{
  await mockBackend(page,{projectFixture:true})
  const records=projectRecords(),projects=JSON.parse(records.homehq_items_v1.value)
  projects[0]={...projects[0],startDate:dateKey(),due:dateKey(),pushToFamilyCalendar:true}
  records.homehq_items_v1.value=JSON.stringify(projects)
  await page.route('**/.netlify/functions/household-state**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({records,serverTime:new Date().toISOString()})}))
  const prepared=[],calendarWrites=[]
  page.on('request',request=>{if(request.url().includes('/icloud-calendar')&&request.method()!=='GET')calendarWrites.push(request.method())})
  await page.route('**/.netlify/functions/brevity-assistant-actions?action=prepare-project-calendar',route=>{
    const input=route.request().postDataJSON();prepared.push(input)
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({proposal:{id:'apple-project-review',summary:'Publish saved Kitchen refresh to Apple Calendar. Later changes require republishing.',risk:'confirmation',operations:[{id:'apple-project-op',type:'calendar.create',domain:'calendar',description:'Publish the saved project dates and RACI members to Apple Calendar',targetId:'project-kitchen-1',payload:{title:'Kitchen refresh',date:dateKey(),allDay:true},allowedScopes:['this-item'],defaultScope:'this-item',risk:'confirmation'}]}})})
  })
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household Management',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Projects',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Publish project Kitchen refresh to Apple Calendar',exact:true}).click()
  await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
  expect(prepared).toEqual([{projectId:'kitchen-1',intent:'publish',expectedVersion:records.homehq_items_v1.version}])
  expect(calendarWrites).toEqual([])
})


test('Family Calendar uses one month scope when navigating and switching views',async({page},testInfo)=>{
  const [year,month]=dateKey().split('-').map(Number)
  const monthKey=offset=>{const d=new Date(year,month-1+offset,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}
  await page.route('**/.netlify/functions/icloud-calendar*',route=>route.fulfill({json:{connected:true,syncedAt:new Date().toISOString(),events:[-1,0,1].map(offset=>({id:`scope-${offset}`,uid:`scope-${offset}`,title:`Scope event ${offset}`,date:`${monthKey(offset)}-15`,owner:'Family',source:'icloud'}))}}))
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Household Management',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Family Calendar',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Month',exact:true}).click()
  const picker=page.getByLabel('Calendar month',{exact:true}),grid=page.locator('.family-calendar-scroll')
  await expect(page.getByLabel('Select calendar timeframe')).toHaveCount(0)
  await expect(picker).toHaveValue(monthKey(0))
  await expect(grid).toContainText('Scope event 0')
  await page.getByRole('button',{name:'Previous month',exact:true}).click()
  await expect(picker).toHaveValue(monthKey(-1))
  await expect(grid).toContainText('Scope event -1')
  await expect(grid).not.toContainText('Scope event 0')
  await page.getByRole('button',{name:'Next month',exact:true}).click()
  await page.getByRole('button',{name:'Next month',exact:true}).click()
  await expect(picker).toHaveValue(monthKey(1))
  await expect(grid).toContainText('Scope event 1')
  await page.getByRole('button',{name:'This month',exact:true}).click()
  await expect(picker).toHaveValue(monthKey(0))
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await page.getByLabel('Select calendar timeframe').selectOption('last-month')
  await expect(page.locator('.family-calendar-mobile-agenda')).toContainText('Scope event -1')
  await page.getByRole('button',{name:'Month',exact:true}).click()
  await expect(picker).toHaveValue(monthKey(-1))
  await expect(grid).toContainText('Scope event -1')
  await expect(page.locator('.family-calendar-mobile-agenda')).not.toBeVisible()
})

test('Family Calendar custom agenda and December navigation retain the correct events',async({page},testInfo)=>{
  const events=[['dec-early','Earlier December event','2026-12-05'],['dec-end','December boundary event','2026-12-31'],['jan-start','January boundary event','2027-01-02']].map(([id,title,date])=>({id,uid:id,title,date,owner:'Family',source:'icloud'}))
  await page.route('**/.netlify/functions/icloud-calendar*',route=>route.fulfill({json:{connected:true,syncedAt:new Date().toISOString(),events}}))
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Household Management',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Family Calendar',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await page.getByLabel('Select calendar timeframe').selectOption('custom')
  await page.getByLabel('From date',{exact:true}).fill('2026-12-31')
  await page.getByLabel('To date',{exact:true}).fill('2027-01-02')
  const agenda=page.locator('.family-calendar-mobile-agenda')
  await expect(agenda).toContainText('December boundary event')
  await expect(agenda).toContainText('January boundary event')
  await expect(agenda).not.toContainText('Earlier December event')
  await page.getByRole('button',{name:'Month',exact:true}).click()
  await expect(page.getByLabel('Calendar month',{exact:true})).toHaveValue('2026-12')
  const grid=page.locator('.family-calendar-scroll')
  await expect(grid).toContainText('Earlier December event')
  await expect(grid).toContainText('December boundary event')
  await page.getByRole('button',{name:'Next month',exact:true}).click()
  await expect(page.getByLabel('Calendar month',{exact:true})).toHaveValue('2027-01')
  await expect(grid).toContainText('January boundary event')
  await expect(grid).not.toContainText('December boundary event')
  await page.getByLabel('Calendar month',{exact:true}).fill('2026-12')
  await expect(grid).toContainText('December boundary event')
})

test('meal editor scales servings and prepares an exact recipe review without applying it',async({page})=>{
  const prepared=[],executed=[]
  await page.route('**/.netlify/functions/meal-plans?*',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({...mealPlanResponse(),libraryVersion:7})}))
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))executed.push(request)})
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await page.addStyleTag({content:'.meal-planner-controls .ti::before { content: "decorative-icon"; }'})
  await page.getByRole('button',{name:'Meal Library',exact:true}).click()
  await page.getByRole('button',{name:'View Eggs and Toast details',exact:true}).first().click()
  await page.getByRole('button',{name:'Edit meal',exact:true}).click()
  const editor=page.getByRole('dialog',{name:'Edit meal',exact:true})
  await editor.getByLabel('Meal title').fill('Larger breakfast')
  await expect(editor.getByLabel('Library category',{exact:true}).locator('option')).toHaveText(['Complete meals','Sides','Individual foods / ingredients'])
  await editor.getByLabel('Library category',{exact:true}).selectOption('ingredient')
  await editor.screenshot({path:`test-results/meal-editor-${test.info().project.name}.png`})
  await editor.getByLabel('Serving multiplier').fill('1.5')
  await editor.getByRole('button',{name:'Resize serving and macros'}).click()
  await expect(editor.getByLabel('Protein (g)',{exact:true})).toHaveValue('33')
  await editor.getByRole('button',{name:'Review meal changes'}).click()
  await expect.poll(()=>prepared.length).toBe(1)
  expect(prepared[0].expectedVersion).toBe(7)
  expect(prepared[0].operation.targetId).toBe('breakfast-eggs')
  expect(JSON.parse(prepared[0].operation.payload.recipeJson).mealType).toBe('ingredient')
  expect(JSON.parse(prepared[0].operation.payload.recipeJson).macros.calories).toBe(525)
  expect(executed).toHaveLength(0)
})

test('meal ingredient edits require fresh nutrition or explicit manual verification',async({page})=>{
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await page.getByRole('button',{name:'Meal Library',exact:true}).click()
  await page.getByRole('button',{name:'View Eggs and Toast details',exact:true}).first().click()
  await page.getByRole('button',{name:'Edit meal',exact:true}).click()
  const editor=page.getByRole('dialog',{name:'Edit meal',exact:true})
  await editor.getByLabel('Ingredients (one per line)').fill('2 eggs')
  await expect(editor.getByRole('button',{name:'Review meal changes'})).toBeDisabled()
  await editor.getByRole('button',{name:'Recalculate from ingredients'}).click()
  await expect(editor.getByLabel('Calories',{exact:true})).toHaveValue('167.5')
  await expect(editor.getByLabel('Serving size',{exact:true})).toHaveValue('1 pancake')
  await expect(editor.getByRole('button',{name:'Review meal changes'})).toBeEnabled()
  await editor.getByLabel('Protein (g)',{exact:true}).fill('10')
  await expect(editor.getByRole('button',{name:'Review meal changes'})).toBeDisabled()
  await editor.getByRole('checkbox').check()
  await expect(editor.getByRole('button',{name:'Review meal changes'})).toBeEnabled()
})

test('missing meal photos generate automatically and replace placeholders without a click',async({page})=>{
  await page.goto('about:blank')
  const jobs=[],meals=mealPlanResponse().library
  await page.route('**/.netlify/functions/meal-image-generate-background',async route=>{
    jobs.push(route.request().postDataJSON());await route.fulfill({status:202,contentType:'application/json',body:JSON.stringify({accepted:true})})
  })
  await page.route('**/.netlify/functions/meal-image-job-status?*',async route=>{
    const id=new URL(route.request().url()).searchParams.get('jobId').replace(/^auto-/,'')
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({state:'ready',meal:{...meals.find(meal=>meal.id===id),image:'/meal-images/breakfast-01.webp'}})})
  })
  await page.goto('/?view=today');await openTodayDetails(page)
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await expect.poll(()=>jobs.length).toBeGreaterThan(0)
  expect(jobs[0].onlyIfMissing).toBe(true)
  expect(jobs[0].jobId).toBe(`auto-${jobs[0].mealId}`)
  await expect(page.getByRole('img',{name:'Eggs and Toast',exact:true}).first()).toHaveAttribute('src','/meal-images/breakfast-01.webp')
  expect(jobs.filter(job=>job.mealId==='breakfast-eggs')).toHaveLength(1)
})

test('Finance reconciliation recommends matches and opens approval without mutating records',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value)
  const future=new Date(`${dateKey()}T12:00:00Z`);future.setUTCDate(future.getUTCDate()+2)
  const projected=future.toISOString().slice(0,10)
  finance.transactions=[{id:'sawnee-plan',name:'Sawnee EMC - Electric',type:'expense',amount:1204,acct:'a1',freq:'once',start:projected,end:projected}]
  records.lslj_finance_v9.value=JSON.stringify(finance)
  records.plaid_actuals_cache.value=JSON.stringify([{id:'sawnee-posted',accountId:'plaid-operating',name:'SAWNEE EMC BANK DRAFT',category:'UTILITIES',amount:1210,date:dateKey(),pending:false}])
  let writes=0,prepared=null
  await page.route('**/.netlify/functions/household-state*',async route=>{
    if(route.request().method()!=='GET')writes++
    await route.fulfill({json:{records,serverTime:new Date().toISOString()}})
  })
  page.on('request',request=>{
    const url=new URL(request.url())
    if(url.pathname.endsWith('/brevity-assistant-actions')&&url.searchParams.get('action')==='prepare-direct')prepared=request.postDataJSON()
    if(url.pathname.endsWith('/brevity-assistant-actions')&&url.searchParams.get('action')==='execute')writes++
  })
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Dashboard',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  const report=page.getByRole('region',{name:'Automatic reconciliation recommendations'})
  await expect(report).toContainText('1 suggestions')
  await expect(report).toContainText('Amount difference: $6.00')
  await expect(report).toContainText('Accept opens a review before changing an occurrence.')
  expect(writes).toBe(0)
  const choice=report.locator('.reconciliation-choice').first()
  const checkbox=await choice.getByRole('checkbox').boundingBox(),text=await choice.locator('div').first().boundingBox()
  expect(checkbox.width).toBeLessThanOrEqual(24)
  expect(text.width).toBeGreaterThan(180)
  // A bank balance update on another device changes the version, not the
  // selected match. Preparation must fetch it without applying any change.
  records.lslj_finance_v9={...records.lslj_finance_v9,version:7,updatedAt:new Date().toISOString()}
  await report.locator('.reconciliation-choice').first().getByRole('checkbox').check()
  await report.getByRole('button',{name:'Accept 1 selected matches'}).click()
  const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(review).toContainText('Sawnee')
  await expect(review).toContainText('Future occurrences stay unchanged')
  await expect(review).toContainText('$1,204.00'.replace(',',''))
  expect(prepared.expectedVersion).toBe(7)
  expect(prepared.operations).toHaveLength(1)
  expect(prepared.operations[0].payload.reconciliation.actualId).toBe('sawnee-posted')
  expect(prepared.operations[0].targetDate).toBe(projected)
  expect(prepared.operations[0].payload.date).toBe(dateKey())
  expect(writes).toBe(0)
})

test('Finance combines Operating and Savings while excluding Renovation across views',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value)
  finance.accounts.push(
    {id:'savings',name:'Savings Account',type:'savings',balance:2000,plaidAccountId:'bank-savings',plaidType:'depository',plaidSubtype:'savings'},
    {id:'renovation',name:'Renovation Account',type:'checking',balance:3000,plaidAccountId:'bank-renovation',plaidType:'depository',plaidSubtype:'checking'})
  finance.transactions=finance.accounts.map((account,index)=>({id:`planned-${account.id}`,name:`${account.name} expense`,type:'expense',amount:(index+1)*10,acct:account.id,freq:'once',start:dateKey(),end:dateKey()}))
  records.lslj_finance_v9.value=JSON.stringify(finance)
  records.plaid_actuals_cache.value='[]'
  await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Dashboard',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  const filters=page.getByRole('navigation',{name:'Finance account filters'})
  await filters.getByRole('button',{name:'Savings Account',exact:true}).click()
  await expect(filters.getByRole('button',{name:'Operating Account',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(filters.getByRole('button',{name:'Savings Account',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(filters.getByRole('button',{name:'Renovation Account',exact:true})).toHaveAttribute('aria-pressed','false')
  for(const view of ['Transactions','Cash Forecast','Reporting']){
    await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button',{name:view,exact:true}).click();await closeMenuIfMobile(page,testInfo)
    if(view==='Cash Forecast')await page.locator('.finance-forecast-accounts > summary').click()
    await expect(filters.getByRole('button',{name:'Operating Account',exact:true})).toHaveAttribute('aria-pressed','true')
    await expect(filters.getByRole('button',{name:'Savings Account',exact:true})).toHaveAttribute('aria-pressed','true')
    await expect(filters.getByRole('button',{name:'Renovation Account',exact:true})).toHaveAttribute('aria-pressed','false')
    if(view==='Transactions'){
      await page.getByRole('button',{name:'Scheduled activity',exact:true}).click()
      await expect(page.getByText('Operating Account expense',{exact:true})).toBeVisible()
      await expect(page.getByText('Savings Account expense',{exact:true})).toBeVisible()
      await expect(page.getByText('Renovation Account expense',{exact:true})).toHaveCount(0)
    }
  }
  await filters.getByRole('button',{name:'All',exact:true}).click()
  await expect(filters.getByRole('button',{name:'All',exact:true})).toHaveAttribute('aria-pressed','true')
  await filters.getByRole('button',{name:'Renovation Account',exact:true}).click()
  await expect(filters.getByRole('button',{name:'Operating Account',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(filters.getByRole('button',{name:'Savings Account',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(filters.getByRole('button',{name:'Renovation Account',exact:true})).toHaveAttribute('aria-pressed','false')
})

test('Calendar income editor reviews payer changes without applying them',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),prepared=[]
  finance.transactions=[{id:'payroll',name:'Genesco payroll fixture',type:'income',amount:721.9,acct:'a1',freq:'weekly',start:dateKey(),end:'',cat:'Income'}]
  records.lslj_finance_v9.value=JSON.stringify(finance);records.plaid_actuals_cache.value='[]'
  let writes=0
  await page.route('**/.netlify/functions/household-state*',route=>{if(route.request().method()!=='GET')writes++;return route.fulfill({json:{records,serverTime:new Date().toISOString()}})})
  await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({json:{version:1,isAdmin:true,vendors:[{id:'genesco',name:'Genesco',accessMembers:[],documents:[]}],links:{}}}))
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))writes++})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  const agenda=page.locator('.finance-calendar-mobile-agenda')
  if(await agenda.isVisible()){
    const todayRow=agenda.locator(':scope > [role="button"]').filter({hasText:'Today ·'})
    if(await todayRow.getAttribute('aria-expanded')!=='true')await todayRow.click()
  }else{
    const todayCell=page.locator('.cal-cell.is-today')
    if(!(await todayCell.getAttribute('class')||'').includes('is-selected'))await todayCell.locator('.finance-calendar-day-number').click()
  }
  await page.locator('.finance-card').filter({has:page.locator('.finance-calendar-day-header')}).getByText('Genesco payroll fixture',{exact:true}).click()
  const editor=page.locator('.finance-calendar-editor-dialog')
  await expect(editor.getByLabel('Income payer')).toBeVisible()
  await editor.getByRole('combobox',{name:'Income payer',exact:true}).fill('Gene')
  await expect(editor.getByRole('option',{name:'Genesco',exact:true})).toBeVisible()
  await editor.getByRole('option',{name:'Genesco',exact:true}).click()
  await expect(editor.getByRole('button',{name:'Review move and reconcile'})).toBeDisabled()
  await expect(editor).toContainText('Choose a different bank posting date')
  const datesFit=await editor.locator('input[type="date"]').evaluateAll(inputs=>inputs.every(input=>input.getBoundingClientRect().right<=input.parentElement.getBoundingClientRect().right+1))
  expect(datesFit).toBe(true)
  await editor.getByRole('button',{name:'Review scheduled change'}).click()
  await page.getByRole('button',{name:/This item only/}).click()
  await expect.poll(()=>prepared.length).toBe(1)
  expect(prepared[0].operation.payload.vendorId).toBe('genesco')
  expect(prepared[0].operation.targetId).toBe('payroll')
  expect(writes).toBe(0)
})

test('Apple calendar sources require explicit member selection and prepare review without applying',async({page},testInfo)=>{
  await page.route('**/.netlify/functions/brevity-assistant-actions?action=history',route=>route.fulfill({json:{member:'Larry',role:'admin',permissions:{Larry:{planning:true,calendar:true}},history:[]}}))
  const familyId=`apple-${'a'.repeat(64)}`,personalId=`apple-${'b'.repeat(64)}`,churchId=`apple-${'c'.repeat(64)}`
  const prepared=[],executed=[]
  await page.route('**/.netlify/functions/icloud-calendar*',route=>route.fulfill({json:route.request().url().includes('action=sources')?{version:5,selected:[],calendars:[{id:familyId,name:'Family',primary:true},{id:personalId,name:'Personal appointments',primary:false},{id:churchId,name:'Ministry',primary:false}]}:{events:[],calendar:'Family'}}))
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))executed.push(request)})
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Household Management',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Family Calendar',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Calendar sources',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Apple calendar sources',exact:true})
  await expect(dialog).toContainText('visible to the whole household')
  await expect(dialog.getByLabel('Assign Personal appointments (bbbbbbbb)')).toHaveValue('')
  await dialog.getByLabel('Assign Personal appointments (bbbbbbbb)').selectOption('Larry')
  await dialog.getByLabel('Assign Ministry (cccccccc)').selectOption('Church Triumphant')
  await dialog.getByRole('button',{name:'Review connections'}).click()
  await expect.poll(()=>prepared.length).toBe(1)
  expect(prepared[0].expectedVersion).toBe(5)
  expect(prepared[0].operation.type).toBe('apple.sources.update')
  expect(prepared[0].operation.payload.sources).toEqual([{id:personalId,name:'Personal appointments',owner:'Larry'},{id:churchId,name:'Ministry',owner:'Church Triumphant'}])
  expect(executed).toHaveLength(0)
})

test('Finance reconciliation refresh rejects changed match evidence before preparing approval',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value)
  finance.transactions=[{id:'utility-plan',name:'Sawnee EMC - Electric',type:'expense',amount:1204,acct:'a1',freq:'once',start:dateKey(),end:dateKey()}]
  const actual={id:'utility-posted',accountId:'plaid-operating',name:'SAWNEE EMC BANK DRAFT',category:'UTILITIES',amount:1210,date:dateKey(),pending:false}
  records.lslj_finance_v9.value=JSON.stringify(finance)
  records.plaid_actuals_cache.value=JSON.stringify([actual])
  const prepared=[]
  await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON())})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Dashboard',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  const report=page.getByRole('region',{name:'Automatic reconciliation recommendations'})
  await expect(report).toContainText('Amount difference: $6.00')
  records.plaid_actuals_cache={...records.plaid_actuals_cache,value:JSON.stringify([{...actual,amount:1211}]),version:8,updatedAt:new Date().toISOString()}
  await report.locator('.reconciliation-choice').first().getByRole('checkbox').check()
  await report.getByRole('button',{name:'Accept 1 selected matches'}).click()
  await expect(report.locator('.reconciliation-message')).toContainText('report changed')
  await expect(report).toContainText('Amount difference: $7.00')
  expect(prepared).toHaveLength(0)
  await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toHaveCount(0)
})

test('Empty payer picker reviews creation and keeps the transaction draft',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),prepared=[]
  finance.transactions=[{id:'payroll',name:'Genesco payroll fixture',type:'income',amount:721.9,acct:'a1',freq:'weekly',start:dateKey(),end:'',cat:'Income'}]
  records.lslj_finance_v9.value=JSON.stringify(finance);records.plaid_actuals_cache.value='[]'
  let writes=0, payerOptions=[]
  await page.route('**/.netlify/functions/household-state*',route=>{if(route.request().method()!=='GET')writes++;return route.fulfill({json:{records,serverTime:new Date().toISOString()}})})
  await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({json:{version:1,isAdmin:true,vendors:payerOptions,links:{}}}))
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))writes++})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  const agenda=page.locator('.finance-calendar-mobile-agenda')
  if(await agenda.isVisible()){
    const todayRow=agenda.locator(':scope > [role="button"]').filter({hasText:'Today ·'})
    if(await todayRow.getAttribute('aria-expanded')!=='true')await todayRow.click()
  }else{
    const todayCell=page.locator('.cal-cell.is-today')
    if(!(await todayCell.getAttribute('class')||'').includes('is-selected'))await todayCell.locator('.finance-calendar-day-number').click()
  }
  await page.locator('.finance-card').filter({has:page.locator('.finance-calendar-day-header')}).getByText('Genesco payroll fixture',{exact:true}).click()
  const editor=page.locator('.finance-calendar-editor-dialog')
  await expect(editor.getByLabel('Income payer')).toBeVisible()
  await editor.getByRole('combobox',{name:'Income payer',exact:true}).fill('New payer')
  await expect(editor.getByRole('status')).toContainText('No matching saved')
  await expect(editor.getByRole('listbox',{name:'Income payer matches'}).getByRole('option')).toHaveCount(0)
  expect(prepared).toHaveLength(0)
  await editor.getByRole('button',{name:'Create new: New payer',exact:true}).scrollIntoViewIfNeeded()
  await page.screenshot({path:`test-results/payer-search-${testInfo.project.name}.png`})
  await editor.getByRole('button',{name:'Create new: New payer',exact:true}).click()
  await expect(page.locator('.brevity-action-review')).toContainText('Create payer New payer')
  await expect.poll(()=>prepared.length).toBe(1)
  expect(prepared[0].operation).toMatchObject({type:'vendor.create',payload:{name:'New payer',accessMembers:[]}})
  expect(writes).toBe(0)
  await page.locator('.brevity-action-review').getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
  await expect(editor.getByPlaceholder('e.g. Mortgage, Paycheck, Car insurance')).toHaveValue('Genesco payroll fixture')
  payerOptions=[{id:'genesco',name:'Genesco',accessMembers:[],documents:[]}]
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('brevity-action-completed')))
  await editor.getByRole('combobox',{name:'Income payer',exact:true}).fill('Gene')
  await expect(editor.getByRole('option',{name:'Genesco',exact:true})).toBeVisible()
  await editor.getByRole('combobox',{name:'Income payer',exact:true}).press('ArrowDown')
  await editor.getByRole('combobox',{name:'Income payer',exact:true}).press('Enter')
  await expect(editor.getByRole('combobox',{name:'Income payer',exact:true})).toHaveValue('Genesco')
  await expect(editor.getByRole('button',{name:'Review move and reconcile'})).toBeDisabled()
  await expect(editor).toContainText('Choose a different bank posting date')
  const datesFit=await editor.locator('input[type="date"]').evaluateAll(inputs=>inputs.every(input=>input.getBoundingClientRect().right<=input.parentElement.getBoundingClientRect().right+1))
  expect(datesFit).toBe(true)
  await editor.getByRole('button',{name:'Review scheduled change'}).click()
  await page.getByRole('button',{name:/This item only/}).click()
  await expect.poll(()=>prepared.length).toBe(2)
  expect(prepared[1].operation.payload.vendorId).toBe('genesco')
  expect(prepared[1].operation.targetId).toBe('payroll')
  expect(writes).toBe(0)
})


test('Budget uses reviewed targets with scheduled defaults and posted cash entry for its own month',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value)
  finance.accounts.push({id:'other',name:'Other account',type:'checking',balance:100,plaidAccountId:'other-bank',plaidType:'depository',plaidSubtype:'checking'})
  const month=dateKey().slice(0,7),date=month+'-01',next=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),1)
  const nextDate=`${next.getFullYear()}-${String(next.getMonth()+1).padStart(2,'0')}-01`
  finance.transactions=[
    {id:'monthly-income',acct:'a1',name:'Regular payroll fixture',type:'income',freq:'monthly',start:date,amount:1000},
    {id:'once-income',acct:'a1',name:'One-time bonus fixture',type:'income',freq:'once',start:date,amount:500},
    {id:'monthly-expense',acct:'a1',name:'Recurring rent fixture',cat:'Housing',type:'expense',freq:'monthly',start:date,amount:200},
    {id:'once-expense',acct:'a1',name:'One-time repair fixture',cat:'Housing',type:'expense',freq:'once',start:date,amount:100},
    {id:'moved',acct:'a1',name:'Moved occurrence fixture',cat:'Food',type:'expense',freq:'once',start:date,amount:40},
    {id:'next-month',acct:'a1',name:'Next month bonus fixture',type:'income',freq:'once',start:nextDate,amount:666},
  ]
  records.lslj_finance_v9.value=JSON.stringify(finance)
  records.lslj_budget_v1={key:'lslj_budget_v1',version:1,updatedAt:new Date().toISOString(),value:JSON.stringify({schemaVersion:2,targets:{a1:{[month.slice(0,4)]:{'a1:monthly-expense':Array(12).fill(0)}}}})}
  const actuals=[
    {id:'expense',name:'Posted grocery fixture',category:'FOOD_AND_DRINK',amount:25},
    {id:'payroll',name:'Posted payroll fixture',category:'INCOME',amount:-100},
    {id:'deposit',name:'Uncategorized deposit fixture',category:'OTHER',amount:-50},
    {id:'refund',name:'Purchase refund fixture',category:'GENERAL_MERCHANDISE',amount:-10},
    {id:'pending',name:'Pending fixture',category:'INCOME',amount:-5000,pending:true},
    {id:'transfer',name:'Transfer fixture',category:'TRANSFER_IN',amount:-700},
    {id:'next',name:'Next month bank fixture',category:'INCOME',amount:-555,date:nextDate},
    {id:'other-account',name:'Other account fixture',category:'INCOME',amount:-99,accountId:'other-bank'},
  ].map(tx=>({date,accountId:'plaid-operating',pending:false,...tx}))
  records.plaid_actuals_cache.value=JSON.stringify(actuals)
  await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
  await page.route('**/.netlify/functions/plaid-transactions*',route=>route.fulfill({json:{connected:true,transactions:actuals,errors:[],syncedAt:new Date().toISOString()}}))
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Budget',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await expect(page.getByRole('combobox',{name:'Select financial timeframe'})).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Income Budgeted $1,500.00',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Expenses Budgeted $140.00',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Income Actual $160.00',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Expenses Actual $25.00',exact:true})).toBeVisible()
  const accountFilters=page.getByRole('navigation',{name:'Finance account filters'})
  await accountFilters.getByRole('button',{name:'All',exact:true}).click()
  await expect(page.getByRole('button',{name:'Income Actual $259.00',exact:true})).toBeVisible()
  await accountFilters.getByRole('button',{name:'Other account',exact:true}).click()
  await expect(page.getByRole('button',{name:'Income Actual $160.00',exact:true})).toBeVisible()
  await expect(page.locator('.finance-budget-line').filter({hasText:'One-time repair fixture'})).toContainText('$100.00')
  for (const label of ['actual','budget']) expect(await page.locator(`.finance-budget-line-${label}`).first().evaluate(el=>getComputedStyle(el,'::before').content)).toBe(JSON.stringify(label==='actual'?'Actual':'Budget'))
  await page.getByRole('button',{name:'Expenses Budgeted $140.00',exact:true}).click()
  await expect(page.getByText('One-time repair fixture',{exact:true})).toBeVisible()
  await expect(page.getByText('Moved occurrence fixture',{exact:true})).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Budget',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Income Actual $160.00',exact:true}).click()
  for(const name of ['Posted payroll fixture','Uncategorized deposit fixture','Purchase refund fixture'])await expect(page.getByText(name,{exact:true})).toBeVisible()
  await expect(page.getByText('Pending fixture',{exact:true})).toHaveCount(0)
  await openMenuIfMobile(page,testInfo);await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Budget',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Next budget month'}).click()
  await expect(page.getByRole('button',{name:'Income Budgeted $1,666.00',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Income Actual $555.00',exact:true})).toBeVisible()
  await page.screenshot({path:`test-results/budget-monthly-${testInfo.project.name}.png`})
})

test('spiritual fallback presents the devotion once with one response and source evidence',async({page},testInfo)=>{
  await mockBackend(page)
  const {buildDeterministicPillarFallback}=await import('../src/household/pillarAnalysisGuardrails.js')
  await page.route('**/.netlify/functions/pillar-analysis',async route=>{
    const input=route.request().postDataJSON()
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({pillar:input.pillar,date:input.date,member:input.currentMember,contextSignature:input.contextSignature,generatedAt:new Date().toISOString(),quality:{status:'evidence-fallback'},analysis:buildDeterministicPillarFallback({pillar:input.pillar,date:input.date,pillarData:input.plan.spiritual,localContext:input.localContext})})})
  })
  await page.goto('/?view=today')
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Spiritual Maturity',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Insights',exact:true}).click()
  await expect(page.locator('.pillar-analysis-command').getByRole('heading',{name:'Weekly Word',exact:true})).toBeVisible()
  await expect(page.locator('.pillar-analysis-command').getByText('Shared household devotion',{exact:true})).toHaveCount(1)
  await expect(page.getByRole('heading',{name:'What Matters Today',exact:true})).toHaveCount(0)
  await expect(page.getByRole('heading',{name:'The Scriptural anchor',exact:true})).toHaveCount(0)
  await expect(page.getByRole('heading',{name:'What This Is Based On',exact:true})).toBeVisible()
  await expect(page.locator('.pillar-action-grid article')).toHaveCount(1)
  await expect(page.locator('.pillar-action-grid')).toContainText('Practice the teaching.')
})


test('Packaged food barcode fills a reviewed reusable snack and preserves fractional macros',async({page})=>{
 await page.route('**/.netlify/functions/packaged-food-lookup',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({product:{name:'Test banana drink',serving:'1 bottle (325 mL)',macros:{calories:160,proteinGrams:30,carbohydrateGrams:4.5,fatGrams:3},warnings:['Check your label.']}})}))
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:/Meal Library$/}).click()
 await page.locator('.meal-library-add').filter({hasText:'Add meal'}).click()
 const dialog=page.getByRole('dialog',{name:'Add a meal'})
 await dialog.getByRole('button',{name:'Packaged food / nutrition label',exact:true}).click()
 await dialog.getByRole('combobox',{name:'Library category',exact:true}).selectOption('ingredient')
 await dialog.getByLabel('Product barcode',{exact:true}).fill('012345678905')
 await dialog.getByRole('button',{name:'Look up barcode',exact:true}).click()
 await expect(dialog.getByLabel('Product name and flavor')).toHaveValue('Test banana drink')
 await expect(dialog.getByLabel('Carbs (g)',{exact:true})).toHaveValue('4.5')
 const request=page.waitForRequest(request=>request.url().includes('/meal-plans')&&request.method()==='POST')
 await dialog.getByRole('button',{name:'Add packaged food to Meal Library',exact:true}).click()
 const payload=(await request).postDataJSON()
 expect(payload.mealType).toBe('ingredient')
 expect(payload.macros.carbohydrateGrams).toBe(4.5)
 expect(payload.date).toBeUndefined()
 await expect(page.getByText(/Test banana drink was added/)).toBeVisible()
})

test('Packaged food photo leaves unreadable macros blank and requires correction',async({page})=>{
 let photoMode=false
 await page.route('**/.netlify/functions/meal-image-import',route=>{
  photoMode=route.request().postDataJSON().packagedFood
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({meals:[{name:'Test label drink',serving:'1 bottle',macros:{calories:160,proteinGrams:30,carbohydrateGrams:4.5,fatGrams:null},warnings:['Fat is unreadable.']}],warnings:[]})})
 })
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:/Meal Library$/}).click()
 await page.locator('.meal-library-add').filter({hasText:'Add meal'}).click()
 const dialog=page.getByRole('dialog',{name:'Add a meal'})
 await dialog.getByRole('button',{name:'Packaged food / nutrition label',exact:true}).click()
 await dialog.getByLabel('Photograph or upload package label').setInputFiles({name:'label.png',mimeType:'image/png',buffer:await page.screenshot()})
 await expect(dialog.getByLabel('Product name and flavor')).toHaveValue('Test label drink')
 expect(photoMode).toBe(true)
 await expect(dialog.getByLabel('Fat (g)',{exact:true})).toHaveValue('')
 await expect(dialog.getByText('Fat is unreadable.',{exact:true})).toBeVisible()
 await dialog.getByRole('button',{name:'Add packaged food to Meal Library',exact:true}).click()
 await expect(dialog).toBeVisible()
 await dialog.getByLabel('Fat (g)',{exact:true}).fill('3')
 await dialog.getByRole('button',{name:'Add packaged food to Meal Library',exact:true}).click()
 await expect(page.getByText(/Test label drink was added/)).toBeVisible()
})

test('meal library labels group both snacks and allow ingredients to be edited',async({page})=>{
 const response=mealPlanResponse()
 const base=response.library[0]
 response.library=[...response.library,{...base,id:'snack-a',name:'First shake',mealType:'snack1'},{...base,id:'snack-b',name:'Second shake',mealType:'snack2'},{...base,id:'ingredient-oats',name:'Rolled oats',mealType:'ingredient'}]
 response.libraryVersion=7
 await page.route('**/.netlify/functions/meal-plans?*',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(response)}))
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:'Meal Library',exact:true}).click()
 const filters=page.getByRole('group',{name:'Filter library categories',exact:true})
 await filters.getByRole('button',{name:/^Individual foods/}).click()
 await expect(page.getByRole('button',{name:'View First shake details',exact:true})).toContainText('Individual foods / ingredients')
 await expect(page.getByRole('button',{name:'View Second shake details',exact:true})).toContainText('Individual foods / ingredients')
 await filters.getByRole('button',{name:/^Individual foods/}).click()
 await page.getByRole('button',{name:'View Rolled oats details',exact:true}).click()
 await expect(page.getByRole('dialog')).toContainText('Individual foods / ingredients')
 await page.getByRole('button',{name:'Edit meal',exact:true}).click()
 await expect(page.getByLabel('Library category',{exact:true})).toHaveValue('ingredient')
})

test('meal editor scrolls to its final fields while review stays in the viewport',async({page})=>{
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:'Meal Library',exact:true}).click()
  await page.getByRole('button',{name:'View Eggs and Toast details',exact:true}).first().click()
 await page.getByRole('button',{name:'Edit meal',exact:true}).click()
 const editor=page.getByRole('dialog',{name:'Edit meal',exact:true})
 const review=editor.getByRole('button',{name:'Review meal changes',exact:true})
 await expect(review).toBeInViewport({ratio:1})
 const scroll=editor.getByRole('region',{name:'Meal editing fields'})
 await scroll.hover()
 await page.mouse.wheel(0,3000)
 await expect(editor.getByLabel('Serving multiplier')).toBeInViewport({ratio:1})
 await expect(review).toBeInViewport({ratio:1})
 await editor.screenshot({path:`test-results/meal-editor-scroll-${test.info().project.name}.png`})
 await page.mouse.wheel(0,-3000)
 await expect(editor.getByLabel('Meal title')).toBeInViewport({ratio:1})
 await expect(review).toBeInViewport({ratio:1})
})

test('weekly groceries add only selected quantities to the shared household list',async({page},testInfo)=>{
 let saved={version:0,items:[],canEdit:true},posts=[]
 await page.route('**/.netlify/functions/grocery-list',async route=>{
  if(route.request().method()==='POST'){
   const body=route.request().postDataJSON();posts.push(body)
   if(body.action==='add')saved={...saved,version:saved.version+1,added:body.items.length,skipped:0,items:[...saved.items,...body.items.map((item,index)=>({...item,id:`item-${saved.items.length+index}`,revision:1,completed:false}))]}
   else saved={...saved,version:saved.version+1,items:saved.items.map(item=>item.id===body.id?{...item,...body.patch,revision:item.revision+1}:item)}
  }
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(saved)})
 })
 await page.route('**/.netlify/functions/meal-plans?*',route=>{
  const first=new URL(route.request().url()).searchParams.get('startDate')||dateKey()
  const response=mealPlanResponse()
  response.days=Array.from({length:7},(_,index)=>{const date=new Date(`${first}T12:00:00Z`);date.setUTCDate(date.getUTCDate()+index);return {date:date.toISOString().slice(0,10),meals:{breakfast:'oats'},resolvedMeals:{breakfast:{id:'oats',name:'Oat bowls',yieldQuantity:1,ingredients:['1 cup oats','1/2 cup milk']}}}})
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(response)})
 })
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:'Weekly groceries',exact:true}).click()
 await page.getByRole('button',{name:'Propose groceries',exact:true}).click()
 const proposal=page.getByRole('region',{name:'Weekly grocery proposal',exact:true})
 await expect(proposal.getByRole('button',{name:'Add to Grocery List',exact:true})).toBeDisabled()
 await proposal.getByLabel('Quantity for oats',{exact:true}).fill('2 bags')
 await proposal.getByRole('checkbox',{name:'oats',exact:true}).check()
 await page.screenshot({path:`test-results/grocery-proposal-${test.info().project.name}.png`,fullPage:true})
 await proposal.getByRole('button',{name:'Add to Grocery List',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Grocery List',exact:true})).toBeVisible()
 expect(posts[0].items).toHaveLength(1);expect(posts[0].items[0].quantity).toBe('2 bags');expect(posts[0].items[0].name).toBe('oats')
 await expect(page.getByRole('heading',{name:'Grocery List',exact:true})).toBeVisible()
 await page.getByText('Update individual items and quantities',{exact:true}).click()
 await expect(page.getByLabel('Quantity for oats',{exact:true})).toHaveValue('2 bags')
 await page.getByLabel('Quantity for oats',{exact:true}).fill('3 bags')
 await page.getByRole('button',{name:'Save quantity',exact:true}).click()
 await expect.poll(()=>saved.items[0].quantity).toBe('3 bags')
 await page.getByLabel('Item name',{exact:true}).fill('Paper towels')
 await page.getByLabel('Quantity',{exact:true}).fill('2 packs')
 await page.getByLabel('Category',{exact:true}).selectOption('Paper Goods')
 await page.getByRole('button',{name:'Add item',exact:true}).click()
 await expect(page.getByRole('checkbox',{name:'Purchased Paper towels',exact:true})).toBeVisible()
 await page.getByRole('checkbox',{name:'Purchased oats',exact:true}).click()
 await expect(page.getByRole('checkbox',{name:'Purchased oats',exact:true})).toHaveCount(0)
 await page.getByLabel('Show items',{exact:true}).selectOption('Purchased')
 await expect(page.getByRole('checkbox',{name:'Purchased oats',exact:true})).toBeChecked()
 await page.getByRole('checkbox',{name:'Purchased oats',exact:true}).click()
 await page.getByLabel('Show items',{exact:true}).selectOption('Needed')
 await expect(page.getByLabel('Quantity for oats',{exact:true})).toHaveValue('3 bags')
 await openMenuIfMobile(page,testInfo)
 await page.reload();await openTodayDetails(page)
 await expect(page.locator('.app-shell')).toBeVisible()
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Household Management',exact:true}).click()
 await page.getByRole('button',{name:'Grocery List',exact:true}).click()
 await expect(page.getByLabel('Quantity for oats',{exact:true})).toHaveValue('3 bags')
 await closeMenuIfMobile(page,testInfo)
 await page.screenshot({path:`test-results/grocery-list-${test.info().project.name}.png`,fullPage:true})
})

test('Recurring discovery reviews six months and stages editable budget and Cash Forecast proposals',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),prepared=[]
  finance.transactions=[];records.lslj_finance_v9.value=JSON.stringify(finance)
  const now=dateKey(),year=Number(now.slice(0,4)),month=Number(now.slice(5,7))
  const actuals=Array.from({length:6},(_,i)=>{const d=new Date(Date.UTC(year,month-7+i,15));return{id:`apple-${i}`,name:'Apple',merchant_name:'Apple',accountId:'plaid-operating',category:'Subscriptions',amount:200,date:d.toISOString().slice(0,10),pending:false}})
  records.plaid_actuals_cache.value=JSON.stringify(actuals)
  records.lslj_budget_v1={key:'lslj_budget_v1',value:'{}',version:1,updatedAt:new Date().toISOString()}
  await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
  await page.route('**/.netlify/functions/plaid-transactions*',route=>route.fulfill({json:{connected:true,transactions:actuals,errors:[],syncedAt:new Date().toISOString()}}))
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON())})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Accounting',exact:true}).click();await closeMenuIfMobile(page,testInfo);await page.getByRole('navigation',{name:'Accounting tabs'}).getByRole('button',{name:'Recurring activity',exact:true}).click()
  const card=page.locator('article.recurring-suggestion').filter({has:page.getByRole('heading',{name:'Apple',exact:true})})
  await expect(card).toContainText('Seen in 6 of 6 completed months')
  await card.getByLabel('Monthly budget target').fill('210')
  await card.getByRole('button',{name:'Add to Budget',exact:true}).click()
  await expect(page.locator('.brevity-action-review')).toBeVisible()
  expect(prepared[0].operation).toMatchObject({type:'budget.update',payload:{value:210,lineName:'Apple',accountId:'a1',month:month-1}})
  await page.locator('.brevity-action-review').getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
  await card.getByLabel('Payment / deposit amount').fill('205')
  const next=new Date(Date.UTC(year,month,15)).toISOString().slice(0,10)
  await card.getByLabel('Next payment / deposit date').fill(next)
  await card.getByRole('button',{name:'Add to Cash Forecast',exact:true}).click()
  await expect(page.locator('.brevity-action-review')).toBeVisible()
  expect(prepared[1].operation).toMatchObject({type:'recurring.create',payload:{amount:205,title:'Apple',accountId:'a1',date:next,frequency:'monthly'}})
  await page.locator('.brevity-action-review').getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
  await card.getByRole('button',{name:'Not recurring / Dismiss'}).click()
  await expect(card).toHaveCount(0)
  await page.getByRole('button',{name:/Restore dismissed suggestions/}).click();await expect(card).toBeVisible()
  await page.screenshot({path:`test-results/recurring-discovery-${testInfo.project.name}.png`})
})

test('iPhone Cash Forecast separates earlier schedules from current and future money',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='iphone','Phone agenda clarity')
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),today=dateKey(),day=Number(today.slice(8))
  test.skip(day===1,'Earlier dates require a day after the first of the month')
  const earlier=today.slice(0,8)+String(day-1).padStart(2,'0')
  finance.transactions.push({id:'past-income',name:'Earlier paycheck',acct:'a1',type:'income',amount:777,freq:'once',start:earlier})
  records.lslj_finance_v9.value=JSON.stringify(finance)
  await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  const agenda=page.locator('.finance-calendar-mobile-agenda')
  await expect(agenda).not.toContainText('Earlier paycheck')
  await expect(agenda).toContainText('Today ·')
  await expect(page.locator('.finance-calendar-month-head')).toBeHidden()
  await expect(page.locator('.finance-calendar-month-grid')).toBeHidden()
  await expect(agenda).toContainText('−$40.00')
  await expect(agenda).not.toContainText('Unassigned')
  await agenda.getByRole('button',{name:/Show earlier days/}).click()
  const past=agenda.locator(':scope > [role="button"]').filter({hasText:'Earlier paycheck'})
  await expect(past).toContainText('Was scheduled')
  await expect(past).toContainText('+$777.00')
  await expect(past).toContainText('Past bank balance unavailable')
  await expect(past.locator('.finance-calendar-agenda-values')).toHaveCount(0)
  await agenda.getByRole('button',{name:/Hide earlier days/}).click()
  await agenda.scrollIntoViewIfNeeded()
  await page.screenshot({path:'test-results/iphone-cash-forecast-clarity.png',fullPage:true})
})

test('household meal calendar reviews portions, a la carte meals and cross-date swaps',async({page},testInfo)=>{
 const {MEAL_LIBRARY}=await import('../src/meals/mealLibrary.js')
 const {createRollingMealDay,resolveMealDay,rollingMealDates}=await import('../src/meals/mealPlanData.js')
 const prepared=[],writes=[]
 page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))writes.push(request)})
 await page.route('**/.netlify/functions/meal-plans?*',route=>{const url=new URL(route.request().url()),start=url.searchParams.get('startDate')||dateKey(),count=Number(url.searchParams.get('count')||7);return route.fulfill({json:{startDate:start,scheduleVersion:3,library:MEAL_LIBRARY,libraryVersion:0,days:rollingMealDates(start,count).map(date=>resolveMealDay(createRollingMealDay(date)))}})})
 await page.route('**/.netlify/functions/meal-nutrition-job-status?*',route=>route.fulfill({json:{state:'ready',nutrition:{yieldQuantity:1,perServingMacros:{calories:500,proteinGrams:45,carbohydrateGrams:40,fatGrams:20},warnings:[]}}}))
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:'Month Plan',exact:true}).click()
 await page.getByLabel('Select month').fill('2026-11')
 await expect(page.locator('.meal-calendar-day')).toHaveCount(30)
 const first=page.locator('.meal-calendar-day').first()
 await first.getByRole('button',{name:'Customize',exact:true}).first().click()
 const editor=page.getByRole('dialog',{name:'Customize this meal'})
 await expect(editor.getByLabel('People eating')).toHaveValue('6')
 await editor.getByLabel('People eating').fill('4')
 const review=editor.getByRole('button',{name:'Review changes',exact:true})
 await expect(review).toBeInViewport({ratio:1})
 await review.click()
 await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
 expect(JSON.parse(prepared.at(-1).operation.payload.commandJson)).toMatchObject({kind:'set',servings:4,date:'2026-11-01'})
 const cancelReview=async()=>{await page.getByRole('dialog',{name:'Review proposed Brevity changes'}).getByRole('button',{name:'Cancel',exact:true}).click();await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)}
 await cancelReview()
 await first.getByRole('button',{name:'Customize',exact:true}).first().click()
 await editor.getByRole('button',{name:'Build à la carte'}).click()
 await editor.getByRole('combobox',{name:'Component',exact:true}).selectOption({label:'Steak'})
 await editor.getByRole('button',{name:'Use component'}).click()
 await editor.getByRole('combobox',{name:'Component',exact:true}).selectOption({label:'Green beans'})
 await editor.getByRole('button',{name:'Use component'}).click()
 await editor.getByRole('combobox',{name:'Component',exact:true}).selectOption({label:'Sweet potato'})
 await editor.getByRole('button',{name:'Use component'}).click()
 await expect(review).toBeDisabled()
 await editor.getByRole('button',{name:'Calculate nutrition',exact:true}).click()
 await expect(review).toBeEnabled()
 await expect(review).toBeInViewport({ratio:1})
 await editor.screenshot({path:`test-results/meal-calendar-editor-${testInfo.project.name}.png`})
 await review.click()
 const custom=JSON.parse(prepared.at(-1).operation.payload.commandJson)
 expect(custom.recipe.ingredients).toEqual(['6 ounces cooked beef sirloin steak','1 cups cooked green beans','6 ounces cooked sweet potato'])
 expect(custom.servings).toBe(6)
 await cancelReview()
 const source=first.locator('.meal-calendar-slot').first(),target=page.locator('.meal-calendar-day').nth(3).locator('.meal-calendar-slot').nth(1)
 if(testInfo.project.name==='desktop-chromium')await source.locator('[draggable]').dragTo(target,{sourcePosition:{x:20,y:70},targetPosition:{x:20,y:30}})
 else{await source.getByRole('button',{name:'Move',exact:true}).click();await target.getByRole('button',{name:'Place here'}).click()}
 await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
 expect(JSON.parse(prepared.at(-1).operation.payload.commandJson)).toEqual({kind:'move',date:'2026-11-01',slot:'breakfast',toDate:'2026-11-04',toSlot:'lunch'})
 expect(writes).toHaveLength(0)
})

test('Meal nutrition ignores a completed calculation after batch yield changes',async({page})=>{
  let pendingStatus
  await page.route('**/.netlify/functions/meal-nutrition-background',route=>route.fulfill({status:202,body:''}))
  await page.route('**/.netlify/functions/meal-nutrition-job-status?*',route=>{pendingStatus=route})
  await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
  await page.locator('.meal-planner-controls button').filter({hasText:'Meal Library'}).click()
  await page.locator('.meal-library-add').filter({hasText:'Add meal'}).click()
  const dialog=page.getByRole('dialog',{name:'Add a meal'})
  await dialog.getByLabel('Meal name').fill('Cabbage for the family')
  await dialog.getByLabel(/Measured ingredients/).fill('6 cups cooked cabbage')
  await dialog.getByLabel('Batch yield').fill('6')
  await dialog.locator('.meal-nutrition-action button').click()
  await expect.poll(()=>Boolean(pendingStatus)).toBe(true)
  await dialog.getByLabel('Batch yield').fill('4')
  await pendingStatus.fulfill({json:{state:'ready',nutrition:{serving:'1 serving',yieldQuantity:6,perServingMacros:{calories:20}}}})
  await expect(dialog.getByLabel('Batch yield')).toHaveValue('4')
  await expect(dialog.getByLabel('Meal name')).toHaveValue('Cabbage for the family')
  await expect(dialog.getByLabel('Calculated nutrition preview')).toHaveCount(0)
  await expect(dialog.locator('footer button.is-primary')).toBeDisabled()
})

test('planned meal Swap opens the full library and reviews a date-only replacement',async({page})=>{
 const prepared=[],writes=[]
 await page.route('**/.netlify/functions/meal-plans?*',route=>{const response=mealPlanResponse();response.scheduleVersion=5;response.days[0].servings={lunch:4};return route.fulfill({json:response})})
 page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))writes.push(request)})
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 const lunch=page.locator('.meal-calendar-day').first().locator('.meal-calendar-slot').nth(1)
 await lunch.getByRole('button',{name:'View Chicken and Vegetables details',exact:true}).click()
 await page.getByRole('dialog').getByRole('button',{name:'Swap meal',exact:true}).click()
 const library=page.getByRole('dialog',{name:'Swap meal',exact:true})
 await expect(library).toContainText('Lunch · 4 people')
 await expect(library.getByRole('button',{name:/All items/})).toHaveAttribute('aria-pressed','true')
 await library.getByRole('searchbox',{name:'Search Meal Library'}).fill('Eggs')
 await library.getByRole('button',{name:'Swap to Eggs and Toast',exact:true}).click()
 await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
 expect(prepared).toHaveLength(1)
 expect(prepared[0].expectedVersion).toBe(5)
 expect(JSON.parse(prepared[0].operation.payload.commandJson)).toEqual({kind:'set',date:dateKey(),slot:'lunch',servings:4,mealId:'breakfast-eggs'})
 expect(writes).toHaveLength(0)
 await page.getByRole('dialog',{name:'Review proposed Brevity changes'}).getByRole('button',{name:'Cancel',exact:true}).click()
 await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
 await expect(lunch).toContainText('Chicken and Vegetables')
 await lunch.getByRole('button',{name:'Swap',exact:true}).click()
 await expect(library).toBeVisible()
 await library.getByRole('button',{name:'Close meal swap'}).click()
 await expect(library).toHaveCount(0)
})

test('Meal Library previews CSV imports and saves favorite and seasonal filters across reloads',async({page})=>{
 const {previewPlanToEatImport}=await import('../src/meals/planToEatImport.js')
 const csv='Title,Course,Servings,Yield,Ingredients,Directions,Public Url,Calories,Fat,Protein,Carbohydrate\nSeasonal carrots,Side Dishes,6,6 servings,6 cups carrots,Roast until cooked,https://app.plantoeat.com/recipes/123,100,2,,20'
 let imported=[];const writes=[]
 await page.route('**/.netlify/functions/meal-plans*',async route=>{
  if(route.request().method()==='POST'){
   const body=route.request().postDataJSON();writes.push(body)
   if(body.action==='import-plan-to-eat'){
    const preview=previewPlanToEatImport(body.csv,imported);imported.push(...preview.meals)
    return route.fulfill({json:{total:preview.total,added:preview.meals.length,skipped:preview.skipped,needsReview:preview.needsReview}})
   }
   if(body.action==='preferences'){
    imported=imported.map(meal=>meal.id===body.mealId?{...meal,...body.preferences}:meal)
    return route.fulfill({json:{meal:imported.find(meal=>meal.id===body.mealId)}})
   }
  }
  const response=mealPlanResponse();response.library.push(...imported)
  return route.fulfill({json:response})
 })
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:'Meal Library',exact:true}).click()
 await page.getByRole('button',{name:'Import Plan to Eat CSV'}).click()
 const dialog=page.getByRole('dialog',{name:'Import Plan to Eat recipes'})
 await dialog.getByLabel('Plan to Eat CSV').setInputFiles({name:'recipes.csv',mimeType:'text/csv',buffer:Buffer.from(csv)})
 await expect(dialog).toContainText('1 recipes found · 1 new · 0 duplicates skipped · 1 need recipe or nutrition review')
 await dialog.getByRole('button',{name:'Import 1 recipes',exact:true}).click()
 await expect(dialog).toHaveCount(0)
 await page.getByRole('button',{name:'View Seasonal carrots details'}).click()
 const details=page.getByRole('dialog',{name:'Seasonal carrots'})
 await expect(details).toContainText('Recipe needs review before planning')
 await details.getByRole('button',{name:'☆ Favorite',exact:true}).click()
 await expect(details.getByRole('button',{name:'★ Favorited',exact:true})).toBeEnabled()
 await details.getByLabel('Fall',{exact:true}).check()
 await expect(details.getByLabel('Fall',{exact:true})).toBeEnabled()
 await details.getByLabel('Winter',{exact:true}).check()
 await expect(details.getByLabel('Winter',{exact:true})).toBeEnabled()
 await details.getByRole('button',{name:'Close meal details'}).click()
 await page.getByRole('button',{name:'★ Favorites',exact:true}).click()
 await expect(page.locator('.meal-library-grid article')).toHaveCount(1)
 await page.getByLabel('Filter by season').selectOption('Summer')
 await expect(page.locator('.meal-library-grid article')).toHaveCount(0)
 await page.getByLabel('Filter by season').selectOption('Winter')
 await expect(page.locator('.meal-library-grid article')).toHaveCount(1)
 await page.reload();await openTodayDetails(page)
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:'Meal Library',exact:true}).click()
 await page.getByRole('button',{name:'★ Favorites',exact:true}).click()
 await expect(page.locator('.meal-library-grid')).toContainText('Fall, Winter')
 await page.getByRole('button',{name:'Import Plan to Eat CSV'}).click()
 await page.getByLabel('Plan to Eat CSV').setInputFiles({name:'recipes.csv',mimeType:'text/csv',buffer:Buffer.from(csv)})
 await expect(page.getByRole('dialog')).toContainText('0 new · 1 duplicates skipped')
 expect(writes.filter(body=>body.action==='preferences')).toHaveLength(3)
})

test('empty snack slots offer an optional library choice for the selected date',async({page})=>{
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 const day=page.locator('.meal-calendar-day').first()
 await expect(day).toContainText('Optional — none added')
 await day.getByRole('button',{name:'Add snack',exact:true}).first().click()
 const picker=page.getByRole('dialog',{name:'Add snack'})
 await expect(picker).toBeVisible()
 await expect(picker.getByRole('searchbox',{name:'Search Meal Library'})).toBeVisible()
 await expect(picker.getByRole('button',{name:'Swap to Eggs and Toast'})).toBeVisible()
})

test('saved a la carte meals can generate a photo from their dated recipe',async({page})=>{
 const date=dateKey(),id=`scheduled-${date}-dinner`
 let image='',requested
 const recipe={id,name:'Steak à la carte',mealType:'dinner',ingredients:['6 ounces cooked steak','1 cup cooked broccoli'],instructions:['Cook and portion.'],serving:'1 person',yieldQuantity:1,macros:{calories:450,proteinGrams:40,carbohydrateGrams:12,fatGrams:25}}
 await page.route('**/.netlify/functions/meal-plans*',route=>{const response=mealPlanResponse();response.days[0].resolvedMeals.dinner={...recipe,image};response.days[0].recipes={dinner:{...recipe,image}};return route.fulfill({json:response})})
 await page.route('**/.netlify/functions/meal-image-generate-background',route=>{const body=route.request().postDataJSON();if(body.mealId!==id)return route.fallback();requested=body;image='/meal-images/dinner-01.webp';return route.fulfill({status:202,body:''})})
 await page.route('**/.netlify/functions/meal-image-job-status?*',route=>requested&&new URL(route.request().url()).searchParams.get('jobId')===requested.jobId?route.fulfill({json:{state:'ready',meal:{...recipe,image}}}):route.fallback())
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:'View Steak à la carte details'}).click()
 const dialog=page.getByRole('dialog',{name:'Steak à la carte'})
 await dialog.getByRole('button',{name:'Generate Image',exact:true}).click()
 await expect(dialog.getByRole('button',{name:'Generate New Image',exact:true})).toBeVisible({timeout:15000})
 expect(requested.mealId).toBe(id)
 await expect(dialog.getByRole('img',{name:'Steak à la carte'})).toHaveAttribute('src',image)
 await expect(dialog.getByRole('button',{name:'Swap meal',exact:true})).toBeVisible()
})

test('meal library starts resumable Brevity image rendering and preserves the library filters',async({page})=>{
 let started=false
 await page.route('**/.netlify/functions/meal-library-images',route=>{if(route.request().method()==='POST')started=true;return route.fulfill({json:{requested:started,active:started,total:5,completed:3,remaining:2,failed:[]}})})
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:'Meal Library',exact:false}).click()
 await expect(page.getByRole('heading',{name:'Meal Library',exact:true})).toBeVisible()
 const batch=page.getByRole('region',{name:'Brevity meal photography'})
 await expect(batch).toContainText('3 of 5 items have Brevity images · 2 remaining')
 await batch.getByRole('button',{name:'Render non-Brevity images'}).click()
 await expect(batch.getByRole('button',{name:'Rendering images…'})).toBeDisabled()
 await expect(batch).toContainText('You can leave this page.')
 expect(started).toBe(true)
 await expect(page.getByLabel('Filter by season')).toBeVisible()
})

test('Today coordinates dental care, maintenance and reviewed meal skipping',async({page},testInfo)=>{
 let care={version:0,items:[]};const prepared=[]
 await page.route('**/.netlify/functions/health-care',route=>{if(route.request().method()==='POST'){const body=route.request().postDataJSON();care={version:care.version+1,items:[{...body.item,id:'care-1'}]}}return route.fulfill({json:care})})
 await page.route('**/.netlify/functions/estate?*',route=>route.fulfill({json:{workspace:{maintenanceEvents:[{id:'service-1',workOrderId:'work-1',scheduledFor:'2026-01-01',status:'due'}],workOrders:[{id:'work-1',title:'Replace HVAC filters',status:'due'}],maintenancePlans:[]}}}))
 await page.reload();await closeMenuIfMobile(page,testInfo);await openTodayDetails(page)
 const health=page.getByRole('region',{name:'Health priorities',exact:true})
 await health.getByRole('button',{name:'Add dental cleaning',exact:true}).click()
 await health.getByRole('combobox',{name:'Household member',exact:true}).selectOption('Terica')
 await health.getByRole('button',{name:'Save health need',exact:true}).click()
 await expect(health).toContainText('Terica · Dental · Needs scheduling')
 await health.getByRole('button',{name:'Edit Teeth cleaning for Terica'}).click()
 await health.getByRole('combobox',{name:'Status',exact:true}).selectOption('Completed')
 await health.getByRole('button',{name:'Save health need',exact:true}).click()
 await expect(health).not.toContainText('Terica · Dental')
 await health.getByLabel('Show completed').check();await expect(health).toContainText('Terica · Dental · Completed')
 await expect(page.getByRole('region',{name:'Household Maintenance',exact:true})).toContainText('Replace HVAC filters')
 page.on('request',r=>{if(r.url().includes('action=prepare-direct'))prepared.push(r.postDataJSON())})
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await page.getByRole('button',{name:`Skip Dinner on ${dateKey()}`,exact:true}).click()
 await page.getByLabel('Who is skipping?').selectOption('household')
 await page.getByRole('button',{name:'Review skip',exact:true}).click()
 await expect.poll(()=>prepared.length).toBe(1)
 const op=prepared[0].operation||prepared[0].operations[0]
 expect(JSON.parse(op.payload.commandJson)).toEqual({kind:'skip',date:dateKey(),slot:'dinner',scope:'household'})
})

test('GOV-001 prepares useful assistance without assigning fallback or changing outcomes',async({page},testInfo)=>{
 const {buildOrchestration}=await import('../src/governance/orchestration.js')
 const date=dateKey(),versions={[`plan:${date}`]:1,'shared:brevity_household_schedule_v1':1,'shared:brevity_household_maintenance_v1':1}
 const data={...buildOrchestration({date,plan:{...plan(),assignments:[{id:'gov-task',title:'Prepare dinner checklist',owner:'Terica',status:'pending'}]},schedule:{routines:[]},maintenance:{},sourceStates:Object.fromEntries(Object.keys(versions).map(key=>[key,'available'])),versions,member:'Larry',isAdmin:true}),enabled:true,isAdmin:true,version:0,canReview:true,caseStoreAvailable:true}
 await page.route('**/.netlify/functions/household-orchestration?*',route=>route.fulfill({json:data}))
 await page.reload();await closeMenuIfMobile(page,testInfo);await openTodayDetails(page)
 const panel=page.getByRole('region',{name:'Brevity can help',exact:true})
 await panel.getByRole('combobox',{name:'Responsibility'}).selectOption(`assignment:${date}:gov-task`)
 await expect(panel).toContainText('Owner: Terica')
 await expect(panel).toContainText('Status: unknown')
 await expect(panel.getByRole('heading',{name:'Prepared next steps'})).toBeVisible()
 await panel.getByText('Decision-ready exception preview',{exact:true}).click()
 await expect(panel).toContainText('Leadership routing has not been approved')
 await expect(panel).toContainText('No persisted assistance attempts')
 await panel.getByLabel('Optional shared coordination note').fill('Checklist ready for owner review.')
 const prepared=[];let executed=0
 page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))executed++})
 await panel.getByRole('button',{name:'Review and retain preparation',exact:true}).click()
 await expect.poll(()=>prepared.length).toBe(1)
 expect(prepared[0].operation.type).toBe('orchestration.case.update')
 expect(prepared[0].operation.payload.sourceVersions).toEqual({[`plan:${date}`]:1})
 expect(prepared[0].operation.payload.event).toBe('prepare')
 expect(executed).toBe(0)
 expect(prepared[0].operation.payload.owner).toBeUndefined()
})

test('GOV-001 policy, support and recovery controls produce reviewed requests on every viewport',async({page},testInfo)=>{
 const {buildOrchestration}=await import('../src/governance/orchestration.js')
 const {defaultPreferences}=await import('../src/governance/governanceModel.js')
 const date=dateKey(),versions={[`plan:${date}`]:1,'shared:brevity_household_schedule_v1':2,'shared:brevity_household_maintenance_v1':1}
 const configuration={effectiveDate:date,reviewDate:date,decisionMaker:'Larry',supportMembers:['Nyla'],workerEnabled:false,promptMinutes:240,threshold:64,recurrenceWindow:28,revision:1,approvedBy:'Lorenzo',approvedRevision:1}
 const data={...buildOrchestration({date,plan:{...plan(),assignments:[{id:'gov-task',title:'Prepare dinner checklist',owner:'Terica',status:'blocked'}]},schedule:{routines:[]},maintenance:{},saved:{policy:configuration},sourceStates:Object.fromEntries(Object.keys(versions).map(key=>[key,'available'])),versions,member:'Larry',isAdmin:true}),enabled:true,isAdmin:true,version:2,canReview:true,caseStoreAvailable:true,configuration,policyActive:true,preferences:defaultPreferences(),preferenceVersion:0,routines:[],recovery:[],workload:[],conflicts:[]}
 await page.route('**/.netlify/functions/household-orchestration?*',route=>route.fulfill({json:data}))
 await page.reload();await closeMenuIfMobile(page,testInfo);await openTodayDetails(page)
 const panel=page.getByRole('region',{name:'Brevity can help',exact:true}),prepared=[]
 page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON())})
 await panel.getByText('GOV-001 approval and authority controls',{exact:true}).click()
 await expect(panel.getByLabel('Designated decision-maker')).toHaveValue('Larry')
 await panel.getByText('My assistance preferences and learning consent',{exact:true}).click()
 await panel.getByLabel('Preparation style').selectOption('options')
 await panel.getByRole('button',{name:'Review my preferences',exact:true}).click()
 await expect.poll(()=>prepared.length).toBe(1)
 expect(prepared[0].operation.payload.style).toBe('options');expect(prepared[0].expectedVersion).toBe(0)
 // Preparing a proposal must not auto-execute; reload dismisses the review before the next independent flow.
 await page.reload();await closeMenuIfMobile(page,testInfo);await openTodayDetails(page)
 await panel.getByRole('combobox',{name:'Responsibility'}).selectOption(`assignment:${date}:gov-task`)
 await panel.getByText('Coordinate support, consequences and decisions',{exact:true}).click()
 await panel.getByLabel('Approved support candidate').selectOption('Nyla')
 await panel.getByRole('button',{name:'Review support request',exact:true}).click()
 await expect.poll(()=>prepared.length).toBe(2)
 expect(prepared[1].operation.payload.recipient).toBe('Nyla');expect(prepared[1].operation.payload.event).toBe('request-support')
 await page.reload();await closeMenuIfMobile(page,testInfo);await openTodayDetails(page)
 await panel.getByText('Recovery Mode',{exact:true}).click()
 await panel.getByLabel('Capacity change and reason').fill('Temporary travel capacity change')
 await panel.getByLabel('Essential outcomes and coverage to protect').fill('Protect meals and required care')
 await panel.getByRole('button',{name:'Review recovery proposal',exact:true}).click()
 await expect.poll(()=>prepared.length).toBe(3)
 expect(prepared[2].operation.type).toBe('orchestration.recovery.update');expect(prepared[2].operation.payload.intent).toBe('propose')
 expect(prepared[2].operation.payload.scheduleVersion).toBe(2)
 await expect(panel).toContainText('Nothing is saved until you confirm')
})

test('GOV-001 audit fixes keep completed learning and paused recovery exit reviewable',async({page},testInfo)=>{
 const {buildOrchestration}=await import('../src/governance/orchestration.js')
 const date=dateKey(),versions={[`plan:${date}`]:1,'shared:brevity_household_schedule_v1':9,'shared:brevity_household_maintenance_v1':1}
 const configuration={effectiveDate:date,reviewDate:date,decisionMaker:'Larry',supportMembers:['Nyla'],workerEnabled:false,promptMinutes:240,threshold:64,recurrenceWindow:28,revision:1}
 const data={...buildOrchestration({date,plan:{...plan(),assignments:[{id:'done-task',title:'Completed dinner preparation',owner:'Larry',status:'completed'}]},schedule:{routines:[]},maintenance:{},sourceStates:Object.fromEntries(Object.keys(versions).map(key=>[key,'available'])),versions,member:'Larry',isAdmin:true}),enabled:true,isAdmin:true,version:2,canReview:true,caseStoreAvailable:true,configuration,policyActive:true,preferenceVersion:0,routines:[],recovery:[],workload:[],conflicts:[]}
 await page.route('**/.netlify/functions/household-orchestration?*',route=>route.fulfill({json:data}))
 await page.reload();await closeMenuIfMobile(page,testInfo);await openTodayDetails(page)
 const panel=page.getByRole('region',{name:'Brevity can help',exact:true}),prepared=[]
 page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON())})
 await panel.getByRole('combobox',{name:'Responsibility'}).selectOption(`assignment:${date}:done-task`)
 await panel.getByText('Coordinate support, consequences and decisions',{exact:true}).click()
 await panel.getByLabel('Shared coordination reason or observed strategy').fill('Preparing ingredients earlier helped.')
 await panel.getByRole('button',{name:'Review what helped',exact:true}).click()
 await expect.poll(()=>prepared.length).toBe(1)
 expect(prepared[0].operation.payload.event).toBe('learn')
 data.paused=true;data.policyActive=false
 data.recovery=[{id:'recovery-audit',title:'Travel recovery',startsOn:date,endsOn:date,status:'active',displayStatus:'active',essential:'Protect care',operations:[],exitOperations:[]}]
 await page.reload();await closeMenuIfMobile(page,testInfo);await openTodayDetails(page)
 await panel.getByText('Recovery Mode',{exact:true}).click()
 await expect(panel.getByRole('button',{name:'Review recovery exit',exact:true})).toBeEnabled()
 await panel.getByRole('button',{name:'Review recovery exit',exact:true}).click()
 await expect.poll(()=>prepared.length).toBe(2)
 expect(prepared[1].operation.payload.intent).toBe('end')
 expect(prepared[1].expectedVersions['shared:brevity_household_schedule_v1']).toBe(9)
})

test('GOV-001 Health follow-up keeps review, explicit closure and private source controls',async({page},testInfo)=>{
 const {buildOrchestration}=await import('../src/governance/orchestration.js')
 const date=dateKey(),versions={'health:care':4},configuration={effectiveDate:date,reviewDate:date,decisionMaker:'Larry',supportMembers:['Nyla'],workerEnabled:false,promptMinutes:240,threshold:64,recurrenceWindow:28,revision:1}
 const data={...buildOrchestration({date,care:{items:[{id:'care-follow',title:'Arrange teeth cleaning',member:'Larry',type:'Dental',status:'Needs scheduling'}]},sourceStates:{'health:care':'available'},versions,member:'Larry',isAdmin:true}),enabled:true,isAdmin:true,version:2,canReview:true,caseStoreAvailable:true,configuration,policyActive:true,routines:[],recovery:[],workload:[],conflicts:[]}
 await page.route('**/.netlify/functions/household-orchestration?*',route=>route.fulfill({json:data}))
 await page.reload();await closeMenuIfMobile(page,testInfo);await openTodayDetails(page)
 const panel=page.getByRole('region',{name:'Brevity can help',exact:true}),prepared=[]
 let executed=0
 page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))executed++})
 await panel.getByRole('combobox',{name:'Responsibility'}).selectOption('care:care-follow')
 await panel.getByText('Coordinate support, consequences and decisions',{exact:true}).click()
 await expect(panel).toContainText('They do not complete or verify the source responsibility')
 await expect(panel.getByLabel('Approved support candidate')).toHaveCount(0)
 await panel.getByLabel('Follow-up delay').selectOption('48')
 await panel.getByRole('button',{name:'Review snooze 48 hours',exact:true}).click()
 await expect.poll(()=>prepared.length).toBe(1)
 expect(prepared[0].operation.payload.sourceVersions).toEqual({'health:care':4})
 expect(prepared[0].operation.payload.event).toBe('snooze')
 expect(Date.parse(prepared[0].operation.payload.snoozeUntil)-Date.now()).toBeGreaterThan(47*3600000)
 expect(executed).toBe(0)
})

test('Spiritual reading preserves note contrast, full screen, and the saved ElevenLabs voice',async({page},testInfo)=>{
  const notes={documentTitle:'Readable Teaching',sermonDate:'2026-10-04',primaryScriptures:[{reference:'Genesis 2:7',explanation:'Formation precedes animation.'}],detailedExposition:[{title:'Practice the Word',paragraphs:['A complete teaching paragraph. '.repeat(150)]}],prayer:['Help us practice the Word.']}
  await page.route('**/.netlify/functions/household-data*',route=>route.fulfill({json:{plan:{...plan(),spiritual:{...plan().spiritual,sermonNotes:notes}}}}))
  await page.addInitScript(()=>{localStorage.setItem('brevity_el_voice_v1','chosen-voice');HTMLMediaElement.prototype.play=function(){return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){}})
  const requests=[]
  await page.route('**/elevenlabs-tts',route=>{requests.push(route.request().postDataJSON());return route.fulfill({contentType:'audio/wav',body:Buffer.from('UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==','base64')})})
  await page.reload();await openTodayDetails(page)
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Spiritual Maturity',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await expect(page.getByRole('button',{name:'Read Spiritual Maturity aloud',exact:true})).toBeVisible()
  const paragraph=page.locator('.sermon-scripture-list p').first()
  await expect(paragraph).toHaveCSS('color','rgb(53, 49, 39)')
  await page.getByRole('button',{name:'Open sermon notes full screen'}).click()
  const dialog=page.getByRole('dialog',{name:'Sermon notes full screen'})
  await expect(dialog).toBeVisible()
  expect(await dialog.evaluate(node=>Math.round(node.getBoundingClientRect().width))).toBe(page.viewportSize().width)
  await dialog.getByRole('button',{name:'Read sermon notes aloud'}).click()
  await expect(dialog.getByRole('button',{name:'Pause reading'})).toBeVisible()
  expect(requests[0].voiceId).toBe('chosen-voice')
  expect(requests[0].text).toContain('Readable Teaching')
  expect(requests[0].text.length).toBeLessThanOrEqual(1800)
  await dialog.getByRole('button',{name:'Pause reading'}).click()
  await expect(dialog.getByRole('button',{name:'Resume reading'})).toBeVisible()
  await dialog.getByRole('button',{name:'Resume reading'}).click()
  await dialog.getByRole('button',{name:'Stop reading'}).click()
  await page.screenshot({path:`test-results/spiritual-reader-${testInfo.project.name}.png`})
  await dialog.getByRole('button',{name:'Close full screen'}).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Open sermon notes full screen'})).toBeFocused()
  await page.evaluate(()=>localStorage.removeItem('brevity_el_voice_v1'))
  await page.getByRole('button',{name:'Read sermon notes aloud'}).click()
  await expect(page.getByText('Choose your ElevenLabs voice in Ask Brevity, then select Read aloud.')).toBeVisible()
  expect(requests).toHaveLength(1)
})

test('Spiritual reader renders the original Word file in an isolated full-screen document',async({page},testInfo)=>{
  const {buildTimesSermonDocx}=await import('../netlify/lib/sermon-times-documents.mjs')
  const notes={documentTitle:'Church Triumphant Teaching Document: The Marred Vessel and the Work of Reformation',primaryScriptures:[{reference:'Genesis 2:7',explanation:'Original Word content.'}],prayer:['Word prayer.']}
  const bytes=await buildTimesSermonDocx(notes,{sermonDate:'2026-10-04'})
  await page.route('**/.netlify/functions/household-data*',route=>route.fulfill({json:{plan:{...plan(),spiritual:{...plan().spiritual,sermonNotes:notes,sermonSource:{...plan().spiritual.sermonSource,document:{files:{docx:'/.netlify/functions/sermon-documents?id=test&format=docx'}}}}}}}))
  let originalDownloads=0
  await page.route('**/.netlify/functions/sermon-original?**',route=>{
    if(new URL(route.request().url()).searchParams.get('download')==='1'){originalDownloads++;return route.fulfill({contentType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',body:bytes})}
    return route.fulfill({json:{documentUrl:`/.netlify/functions/sermon-original?sourceHash=${'a'.repeat(64)}&download=1`}})
  })
  await page.route('**/.netlify/functions/sermon-documents?**',route=>route.fulfill({contentType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',body:bytes}))
  await page.reload();await openTodayDetails(page)
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Spiritual Maturity',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Open sermon notes full screen'}).click()
  const dialog=page.getByRole('dialog',{name:'Sermon notes full screen'})
  await expect(dialog.locator('iframe')).toBeVisible()
  await expect(page.frameLocator('iframe[title="Sermon notes Word document"]').getByText('Genesis 2:7 — Original Word content.',{exact:true})).toBeVisible()
  await expect(page.frameLocator('iframe[title="Sermon notes Word document"]').getByText('Genesis 2:7 — Original Word content.',{exact:true})).toHaveCSS('color','rgb(31, 31, 31)')
  await expect.poll(()=>originalDownloads).toBeGreaterThan(0)
  const documentFrame=page.frameLocator('iframe[title="Sermon notes Word document"]')
  const titleLines=await documentFrame.getByText(notes.documentTitle.toUpperCase(),{exact:true}).evaluate(node=>{
    const range=node.ownerDocument.createRange();range.selectNodeContents(node)
    return [...range.getClientRects()].filter(rect=>rect.height>0).map(rect=>({top:rect.top,height:rect.height})).filter((rect,index,all)=>!all.slice(0,index).some(other=>Math.abs(other.top-rect.top)<1)).sort((a,b)=>a.top-b.top)
  })
  expect(titleLines.length).toBeGreaterThan(1)
  expect(titleLines.every((line,index)=>index===0||line.top>=titleLines[index-1].top+titleLines[index-1].height*.9)).toBe(true)
  expect(await documentFrame.locator('body').evaluate(node=>node.scrollWidth<=node.clientWidth+2)).toBe(true)
  await page.screenshot({path:`test-results/spiritual-word-${testInfo.project.name}.png`})
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('Projected expenses can be edited unassigned and vendor review stays above the retained editor',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),prepared=[]
  finance.transactions=[{id:'rental',name:'National Car Rental fixture',type:'expense',amount:1240,acct:'a1',freq:'monthly',start:dateKey(),end:'',cat:'Transportation'}]
  records.lslj_finance_v9.value=JSON.stringify(finance);records.plaid_actuals_cache.value='[]'
  let writes=0
  await page.route('**/.netlify/functions/household-state*',route=>{if(route.request().method()!=='GET')writes++;return route.fulfill({json:{records,serverTime:new Date().toISOString()}})})
  await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({json:{version:1,isAdmin:true,vendors:[],links:{}}}))
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))writes++})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  // A containing layout must not trap Action Mode below body-level Finance overlays.
  await page.addStyleTag({content:'.app-shell{isolation:isolate}'})
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  const agenda=page.locator('.finance-calendar-mobile-agenda')
  if(await agenda.isVisible()){
    const row=agenda.locator(':scope > [role="button"]').filter({hasText:'Today ·'})
    if(await row.getAttribute('aria-expanded')!=='true')await row.click()
  }else{
    const cell=page.locator('.cal-cell.is-today')
    if(!(await cell.getAttribute('class')||'').includes('is-selected'))await cell.locator('.finance-calendar-day-number').click()
  }
  await page.locator('.finance-card').filter({has:page.locator('.finance-calendar-day-header')}).getByText('National Car Rental fixture',{exact:true}).click()
  const editor=page.locator('.finance-calendar-editor-dialog')
  await expect(editor).toContainText('Vendor (optional)')
  await editor.locator('input[type="number"]').fill('1250')
  await editor.getByRole('combobox',{name:'Expense vendor',exact:true}).fill('Rental vendor fixture')
  await editor.getByRole('button',{name:'Create new: Rental vendor fixture',exact:true}).click()
  const review=page.locator('.brevity-action-review')
  await expect(review).toContainText('Create vendor Rental vendor fixture')
  const cancel=review.getByRole('button',{name:'Cancel',exact:true})
  await cancel.scrollIntoViewIfNeeded()
  expect(await cancel.evaluate(node=>{const r=node.getBoundingClientRect();return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})).toBe(true)
  await page.screenshot({path:`test-results/vendor-review-above-editor-${testInfo.project.name}.png`})
  await cancel.click()
  await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
  await expect(editor.locator('input[type="number"]')).toHaveValue('1250')
  await expect(editor.getByRole('combobox',{name:'Expense vendor',exact:true})).toHaveValue('')
  await editor.getByRole('button',{name:'Review scheduled change',exact:true}).click()
  await page.getByRole('button',{name:/This item only/}).click()
  await expect.poll(()=>prepared.length).toBe(2)
  expect(prepared[1].operation.targetId).toBe('rental')
  expect(prepared[1].operation.payload.amount).toBe(1250)
  expect(prepared[1].operation.payload.vendorId||'').toBe('')
  expect(writes).toBe(0)
})

test('Cash Forecast earlier moves use one occurrence and errors remain readable above navigation',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),prepared=[]
  finance.transactions=[{id:'rental',name:'National Car Rental fixture',type:'expense',amount:1240,acct:'a1',freq:'monthly',start:dateKey(),end:'',cat:'Transportation'}]
  records.lslj_finance_v9.value=JSON.stringify(finance);records.plaid_actuals_cache.value='[]'
  let writes=0
  await page.route('**/.netlify/functions/household-state*',route=>{if(route.request().method()!=='GET')writes++;return route.fulfill({json:{records,serverTime:new Date().toISOString()}})})
  await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({json:{version:1,isAdmin:true,vendors:[],links:{}}}))
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))writes++})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  // A containing layout must not trap Action Mode below body-level Finance overlays.
  await page.addStyleTag({content:'.app-shell{isolation:isolate}'})
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  const agenda=page.locator('.finance-calendar-mobile-agenda')
  if(await agenda.isVisible()){
    const row=agenda.locator(':scope > [role="button"]').filter({hasText:'Today ·'})
    if(await row.getAttribute('aria-expanded')!=='true')await row.click()
  }else{
    const cell=page.locator('.cal-cell.is-today')
    if(!(await cell.getAttribute('class')||'').includes('is-selected'))await cell.locator('.finance-calendar-day-number').click()
  }
  await page.locator('.finance-card').filter({has:page.locator('.finance-calendar-day-header')}).getByText('National Car Rental fixture',{exact:true}).click()
  const editor=page.locator('.finance-calendar-editor-dialog')
  const earlier=new Date(`${dateKey()}T12:00:00Z`);earlier.setUTCDate(earlier.getUTCDate()-1)
  const destination=earlier.toISOString().slice(0,10)
  await editor.locator('input[type="date"]').nth(1).fill(destination)
  await editor.getByRole('button',{name:'Review scheduled change',exact:true}).click()
  const scope=page.getByRole('dialog',{name:'Apply this edit to…'})
  await expect(scope.getByRole('button',{name:/This and future items/})).toBeDisabled()
  await expect(scope).toContainText('To move this charge earlier')
  await page.route('**/.netlify/functions/brevity-assistant-actions?action=prepare-direct',route=>route.fulfill({status:400,json:{error:'Test preparation error. Your charge has not moved. Choose This item only to keep future charges unchanged.'}}))
  await scope.getByRole('button',{name:/This item only/}).click()
  const alert=page.locator('.finance-storage-error')
  await expect(alert).toContainText('Your charge has not moved')
  expect(await alert.evaluate(node=>{const r=node.getBoundingClientRect();return node.parentElement===document.body&&r.left>=0&&r.right<=innerWidth&&node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})).toBe(true)
  await page.screenshot({path:`test-results/finance-earlier-move-error-${testInfo.project.name}.png`})
  await alert.getByRole('button',{name:'Dismiss finance error'}).click()
  await expect(scope).toBeVisible()
  expect(prepared[0].operation.payload.date).toBe(destination)
  expect(prepared[0].operation.targetDate).toBe(dateKey())
  expect(prepared[0].operation.allowedScopes).toEqual(['this-item'])
  expect(writes).toBe(0)
})

test('Apple source filters isolate Family, Terica and Nyla in Today and Family Calendar',async({page},testInfo)=>{
  const events=[
    {id:'family-only',title:'Shared source fixture',appleCalendarOwner:'Family',owner:'Larry',participants:['Nyla']},
    {id:'terica-only',title:'Terica source fixture',appleCalendarOwner:'Terica',owner:'Terica',participants:['Nyla','Larry']},
    {id:'nyla-only',title:'Nyla source fixture',appleCalendarOwner:'Nyla',owner:'Nyla'},
  ].map(row=>({...row,source:'icloud',appleCalendarId:`source-${row.id}`,date:dateKey(),time:'10:00 AM'}))
  await page.route('**/.netlify/functions/icloud-calendar*',route=>route.fulfill({json:{events,connected:true,syncedAt:new Date().toISOString()}}))
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible();await openTodayDetails(page)
  const verify=async(container)=>{
    const filter=page.getByRole('group',{name:'Calendars to show'})
    for(const owner of ['Family','Terica','Nyla','All']){
      await filter.getByRole('button',{name:'All',exact:true}).click()
      if(owner!=='All')await filter.getByRole('button',{name:owner,exact:true}).click()
      for(const event of events){
        if(owner==='All'||event.appleCalendarOwner===owner)await expect(container).toContainText(event.title)
        else await expect(container).not.toContainText(event.title)
      }
    }
  }
  const todayCalendar=page.locator('.today-calendar-agenda')
  await expect(todayCalendar).toContainText('Shared source fixture')
  // Larry is explicitly a participant; the full calendar still filters by source.
  await expect(todayCalendar).toContainText('Terica source fixture')
  await expect(todayCalendar).not.toContainText('Nyla source fixture')
  await expect(todayCalendar.getByRole('group',{name:'Calendars to show'})).toHaveCount(0)
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Household Management',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Family Calendar',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await verify(page.locator('.family-calendar-mobile-agenda'))
})

test('alignment presents the selected date meals, workout and calendar using Today cards',async({page})=>{
  const tomorrow=new Date(`${dateKey()}T12:00:00Z`);tomorrow.setUTCDate(tomorrow.getUTCDate()+1);const next=tomorrow.toISOString().slice(0,10)
  const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30"><rect width="30" height="30" fill="gold"/></svg>')
  const days=[dateKey(),next].map((date,index)=>({date,version:1,meals:{},resolvedMeals:Object.fromEntries(['breakfast','lunch','dinner'].map(slot=>[slot,{id:`${index}-${slot}`,name:`${index?'Tomorrow':'Today'} ${slot} fixture`,image,macros:{calories:350,proteinGrams:30,carbohydrateGrams:20,fatGrams:12}}]))}))
  await page.route('**/.netlify/functions/meal-plans**',route=>route.fulfill({json:{startDate:dateKey(),days,library:days.flatMap(day=>Object.values(day.resolvedMeals))}}))
  await page.route('**/.netlify/functions/icloud-calendar*',route=>route.fulfill({json:{connected:true,syncedAt:new Date().toISOString(),events:[{id:'next-day-visit',date:next,title:'Tomorrow family appointment fixture',time:'10:30 AM',source:'icloud',appleCalendarId:'family-source',appleCalendarOwner:'Family',owner:'Family'}]}}))
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  for(const [timing,date] of [['Today',dateKey()],['Tomorrow',next]]){
    await openTodayDetails(page);await page.getByRole('button',{name:`Edit ${timing.toLowerCase()}’s plan`}).click()
    const steps=page.getByRole('navigation',{name:'Alignment progress'})
    await steps.getByRole('button',{name:'Health & Nutrition'}).click()
    const preview=page.locator('.alignment-day-preview')
    await expect(preview.locator('.today-meal-card img')).toHaveCount(3)
    await expect(preview).toContainText(`${timing} breakfast fixture`)
    await expect(preview).not.toContainText(`${timing==='Today'?'Tomorrow':'Today'} breakfast fixture`)
    await expect(preview.getByLabel('Breakfast nutrition')).toContainText('protein')
    await steps.getByRole('button',{name:'Physical Fitness'}).click()
    await expect(preview.locator('.today-fitness-exercise')).not.toHaveCount(0)
    await expect(preview.locator('.today-fitness-exercise').first().locator('img')).toBeVisible()
    if(timing==='Tomorrow'){
      await steps.getByRole('button',{name:'Household Operations'}).click()
      await expect(preview).toContainText('Tomorrow family appointment fixture')
      await expect(preview.locator('.today-household-chores')).toBeVisible()
    }
    await page.getByRole('button',{name:'Save Local Draft & Exit'}).click()
  }
})

test.describe('persistent meeting recording',()=>{
  test('recording survives Meal Plan and Finance navigation and replays after reload',async({page},testInfo)=>{
    test.setTimeout(60000)
    const archive=new Map(),audio=new Map()
    await page.route('**/.netlify/functions/meeting-recordings*',async route=>{
      const request=route.request(),url=new URL(request.url()),id=url.searchParams.get('id'),chunk=url.searchParams.get('chunk')
      if(request.method()==='POST'){audio.set(`${id}/${chunk}`,request.postDataBuffer());return route.fulfill({json:{saved:true}})}
      if(request.method()==='PUT'){archive.set(id,request.postDataJSON());return route.fulfill({json:{saved:true}})}
      if(chunk!==null)return route.fulfill({contentType:'audio/webm',body:audio.get(`${id}/${chunk}`)})
      if(id)return route.fulfill({json:{record:archive.get(id),chunks:[...audio.keys()].filter(key=>key.startsWith(id+'/')).map(key=>Number(key.split('/')[1]))}})
      return route.fulfill({json:{meetings:[...archive.values()]}})
    })
    await page.route('**/.netlify/functions/finance-meeting-transcribe*',route=>route.fulfill({json:{text:'Recorded household meeting segment.'}}))
    await openTodayDetails(page);await page.getByRole('button',{name:'Edit tomorrow’s plan'}).click()
    await page.getByLabel(/Alignment meeting capture$/).getByRole('button',{name:'Start Meeting',exact:true}).click()
    const hub=page.getByRole('region',{name:'Meeting recorder'})
    await expect(hub).toContainText('Recording · Tomorrow’s Alignment')
    await page.getByRole('navigation',{name:'Alignment progress'}).getByRole('button',{name:'Health & Nutrition'}).click()
    await page.locator('.alignment-day-preview').getByRole('button',{name:'Open Meal Plan',exact:true}).click()
    await expect(hub).toContainText('Recording · Tomorrow’s Alignment')
    await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await closeMenuIfMobile(page,testInfo)
    await expect(hub).toContainText('Recording · Tomorrow’s Alignment')
    await openSettingsSection(page)
    await expect(hub.getByRole('button',{name:'Pause recording',exact:true})).toBeVisible()
    await expect(page.locator('.app-toolbar').getByRole('button',{name:'Meeting History',exact:true})).toHaveCount(0)
    await expect.poll(()=>[...archive.values()].some(row=>row.status==='recording')).toBe(true)
    await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await closeMenuIfMobile(page,testInfo)
    await expect(hub).toContainText('Recording · Tomorrow’s Alignment')
    await expect.poll(()=>audio.size,{timeout:20000}).toBeGreaterThan(0)
    await hub.getByRole('button',{name:'Pause recording',exact:true}).click()
    await expect(hub).toContainText('Paused')
    await expect.poll(()=>[...archive.values()].some(row=>row.status==='paused')).toBe(true)
    await page.waitForTimeout(400)
    const pausedChunks=audio.size
    await page.waitForTimeout(1200)
    expect(audio.size).toBe(pausedChunks)
    await hub.getByRole('button',{name:'Resume recording',exact:true}).click()
    await expect(hub).toContainText('Recording · Tomorrow’s Alignment')
    await hub.getByRole('button',{name:'Pause recording',exact:true}).click()
    await hub.getByRole('button',{name:'Stop Meeting',exact:true}).click()
    await expect.poll(()=>[...archive.values()].some(row=>row.status==='stopped'&&row.transcript.includes('Recorded household')),{timeout:15000}).toBe(true)
    await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
    await openSavedMeetings(page)
    const history=page.getByRole('dialog',{name:'Meeting History'})
    await history.getByRole('navigation',{name:'Saved meetings'}).getByRole('button',{name:'Tomorrow’s Alignment'}).click()
    await expect(history).toContainText('Recorded household meeting segment.')
    const player=history.getByLabel('Meeting playback')
    await expect(player).toBeVisible()
    await expect.poll(()=>player.evaluate(audio=>audio.readyState),{timeout:10000}).toBeGreaterThan(0)
    await player.evaluate(audio=>audio.play())
    await expect.poll(()=>player.evaluate(audio=>audio.currentTime)).toBeGreaterThan(0)
    await history.getByRole('button',{name:'Close Meeting History'}).click()
    await expect(hub.getByRole('button',{name:'Stop Meeting'})).toHaveCount(0)
  })
})

test('Today shows four responsibility blocks and reviews Schedule A without calendar operations',async({page})=>{
 const rhythm=page.getByRole('region',{name:'Daily rhythm'})
 await expect(rhythm).toBeVisible()
 for(const name of ['Anchor Time','Focus Time','Flex Time','Wind Down'])await expect(rhythm.getByText(name,{exact:true})).toBeVisible()
 await rhythm.locator('.rhythm-reference > summary').click()
 await expect(rhythm).toContainText('04:36')
 const request=page.waitForRequest(request=>request.url().includes('brevity-assistant-actions')&&request.method()==='POST'&&request.postData()?.includes('assignment.create'))
 await rhythm.getByRole('button',{name:/Review Schedule A for Larry/}).click()
 const payload=(await request).postDataJSON()
 expect(JSON.stringify(payload)).toContain('schedule-a:Larry:04:36')
 expect(JSON.stringify(payload)).not.toContain('calendar.create')
 await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
})

test('device layout audit covers compact phones, rotation, tablets and wide desktop',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop-chromium','one explicit viewport matrix')
  test.setTimeout(120000)
  for(const [width,height] of [[320,568],[390,844],[844,390],[768,1024],[1024,768],[1440,900],[1920,1080]]){
    await page.setViewportSize({width,height})
    await expect(page.getByRole('heading',{name:/Good (morning|afternoon|evening),/})).toBeVisible()
    const mobile=width<=640||(width<=960&&height<=500)
    await expect(page.getByRole('navigation',{name:'Primary mobile navigation'})).toBeVisible({visible:mobile})
    if(mobile){
      await page.getByRole('navigation',{name:'Primary mobile navigation'}).getByRole('button',{name:/Menu/}).click()
      await expect(page.getByRole('button',{name:'Close navigation',exact:true})).toBeVisible()
      await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Today',exact:true}).click()
      await page.getByRole('button',{name:'Collapse navigation',exact:true}).click()
      await expect(page.getByRole('button',{name:'Close navigation',exact:true})).toHaveCount(0)
    }
    if(!mobile&&width<=1180){
      const toggle=page.getByRole('button',{name:'Expand navigation',exact:true})
      if(await toggle.isVisible())await toggle.click()
      const lanes=await page.evaluate(()=>({sidebar:document.querySelector('.app-sidebar').getBoundingClientRect().right,main:document.querySelector('.app-main').getBoundingClientRect().left}))
      expect(lanes.main).toBeGreaterThanOrEqual(lanes.sidebar-1)
    }
    const rhythm=page.getByRole('region',{name:'Daily rhythm',exact:true})
    await rhythm.locator('.personal-reminders > summary').click()
    const status=page.locator('.app-refresh-status:not(.is-expanded)')
    if(await status.isVisible()){
      const statusBox=await status.boundingBox(),mainBox=await page.locator('.app-main').boundingBox()
      expect(statusBox.y).toBeGreaterThanOrEqual(mainBox.y+mainBox.height-1)
    }
    const target=await rhythm.getByRole('button',{name:'Enable / save reminders'}).boundingBox()
    expect(target.height).toBeGreaterThanOrEqual(44)
    await page.screenshot({path:`test-results/device-rhythm-${width}.png`})
    await expect.poll(()=>page.locator('.app-main').evaluate(e=>e.scrollWidth-e.clientWidth),`Today overflow at ${width}`).toBeLessThanOrEqual(1)
    await rhythm.locator('.personal-reminders > summary').click()
    await openSavedMeetings(page)
    const history=page.getByRole('dialog',{name:'Meeting History'})
    await expect(history).toBeVisible()
    const box=await history.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width)
    expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(height)
    await history.getByRole('button',{name:'Close Meeting History'}).click()
    await page.goto('/?view=today');await openTodayDetails(page)
  }
})


test('Meal Plan separates household skip and push with next meal and next day reviews',async({page})=>{
 const captured=[]
 page.on('request',r=>{if(r.url().includes('action=prepare-direct'))captured.push(r.postDataJSON())})
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 await expect(page.getByText('Skip / push to tomorrow',{exact:true})).toHaveCount(0)
 const calendar=page.getByRole('region',{name:'Meal calendar'})
 await calendar.getByRole('button',{name:`Skip Dinner on ${dateKey()}`,exact:true}).click()
 await page.getByLabel('Who is skipping?').selectOption('self')
 await page.getByRole('button',{name:'Review skip',exact:true}).click()
 await expect.poll(()=>captured.length).toBe(1)
 expect(JSON.parse(captured[0].operation.payload.commandJson)).toEqual({kind:'skip',date:dateKey(),slot:'dinner',scope:'self',member:'Larry'})
 await page.getByRole('dialog',{name:'Review proposed Brevity changes'}).getByRole('button',{name:'Cancel',exact:true}).click()
 await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
 await calendar.getByRole('button',{name:`Push Dinner on ${dateKey()}`,exact:true}).click()
 await page.getByRole('combobox',{name:'Push to',exact:true}).selectOption('next-meal')
 await page.getByRole('button',{name:'Review push',exact:true}).click()
 await expect.poll(()=>captured.length).toBe(2)
 expect(JSON.parse(captured[1].operation.payload.commandJson)).toEqual({kind:'push',date:dateKey(),slot:'dinner',destination:'next-meal'})
 await page.getByRole('dialog',{name:'Review proposed Brevity changes'}).getByRole('button',{name:'Cancel',exact:true}).click()
 await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
 await calendar.getByRole('button',{name:'Push all meals',exact:true}).first().click()
 await page.getByRole('button',{name:'Review push',exact:true}).click()
 await expect.poll(()=>captured.length).toBe(3)
 expect(JSON.parse(captured[2].operation.payload.commandJson)).toEqual({kind:'push',date:dateKey(),slot:'all',destination:'next-day'})
})

test('Meal Plan member skip is personal and household push controls are absent',async({page})=>{
 await page.route('**/.netlify/functions/household-auth?action=session',route=>route.fulfill({json:{authenticated:true,member:'Nyla',role:'member',bootstrapRequired:false}}))
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
 const captured=[];page.on('request',r=>{if(r.url().includes('action=prepare-direct'))captured.push(r.postDataJSON())})
 await openTodayDetails(page)
 await page.getByRole('button',{name:'Open Meal Plan',exact:true}).click()
 const calendar=page.getByRole('region',{name:'Meal calendar'})
 await expect(calendar.getByRole('button',{name:/^Push/})).toHaveCount(0)
 await calendar.getByRole('button',{name:`Skip Dinner on ${dateKey()}`,exact:true}).click()
 await expect(page.getByLabel('Who is skipping?')).toHaveCount(0)
 await page.getByRole('button',{name:'Review skip',exact:true}).click()
 await expect.poll(()=>captured.length).toBe(1)
 expect(JSON.parse(captured[0].operation.payload.commandJson)).toEqual({kind:'skip',date:dateKey(),slot:'dinner',scope:'self',member:'Nyla'})
})

test('Finance hero cards keep graphs and captions separate and expose a page scrollbar',async({page},testInfo)=>{
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Finance',exact:true}).click()
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Dashboard',exact:true}).click()
 await closeMenuIfMobile(page,testInfo)
 await expect(page.locator('.finance-root .month-outlook article')).toHaveCount(6)
 const dashboardLayout=await page.locator('.dash-header').evaluate(e=>{const greeting=e.firstElementChild.getBoundingClientRect(),actions=e.querySelector('.dash-actions').getBoundingClientRect();return {column:getComputedStyle(e).flexDirection==='column',greetingHeight:greeting.height,gap:actions.top-greeting.bottom}})
 if(dashboardLayout.column){expect(dashboardLayout.greetingHeight).toBeLessThan(150);expect(dashboardLayout.gap).toBeLessThan(60)}
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('brevity-app-refresh-started',{detail:{bankUpdateRequested:true}})))
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('brevity-app-refreshed',{detail:{issues:[{source:'Finance & Plaid',message:'Bank refresh timed out (504).'}]}})))
 await expect(page.getByRole('button',{name:'Syncing…',exact:true})).toHaveCount(0)
 await expect(page.locator('.plaid-connect')).toContainText('Bank refresh timed out (504).')

 for(const card of await page.locator('.finance-root .month-outlook article').all()){
  const boxes=await card.evaluate(e=>Object.fromEntries(['h3','strong','small','button'].map(name=>{const r=e.querySelector(name).getBoundingClientRect();return[name,{top:r.top,bottom:r.bottom}]})))
  expect(boxes.small.top).toBeGreaterThanOrEqual(boxes.strong.bottom-1)
  expect(boxes.button.top).toBeGreaterThanOrEqual(boxes.small.bottom-1)
 }
 await expect.poll(()=>page.locator('.app-main').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1)
 await page.screenshot({path:`test-results/finance-hero-${testInfo.project.name}.png`,fullPage:true})
 await expect(page.locator('.finance-vendor-controls')).toHaveCount(0)
 const scroll=await page.locator('.app-main').evaluate(e=>{e.scrollTop=e.scrollHeight;return{top:e.scrollTop,style:getComputedStyle(e).overflowY,color:getComputedStyle(e).scrollbarColor}})
 expect(scroll.style).toBe('scroll');expect(scroll.top).toBeGreaterThan(0);expect(scroll.color).not.toBe('auto')
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Transactions',exact:true}).click()
 await closeMenuIfMobile(page,testInfo)
 const filterBox=await page.locator('.finance-account-filter').boundingBox(),vendorBox=await page.locator('.finance-vendor-controls').boundingBox()
 expect(vendorBox.y).toBeGreaterThanOrEqual(filterBox.y+filterBox.height-1)
})

test('Assistant restores failed requests and retries without duplicating messages',async({page})=>{
 let attempts=0;const captured=[]
 // Simulate an obsolete deferred module URL after a deployment. Sending must
 // use the context code already loaded with the assistant.
 await page.route('**/assets/assistantContext-*.js',route=>route.abort())
 await page.route('**/.netlify/functions/brevity-assistant',route=>{captured.push(route.request().postDataJSON());attempts++;return route.fulfill(attempts===1?{status:503,json:{error:'Assistant temporarily unavailable.'}}:{json:{message:'I can help organize that household chore.'}})})
 await page.getByRole('button',{name:'Open Brevity Assistant',exact:true}).click()
 const assistant=page.locator('.brevity-assistant-drawer.is-open')
 const draft=assistant.locator('textarea')
 await draft.fill('Add a daily chore to clear one tote each day.')
 await assistant.getByRole('button',{name:'Send message',exact:true}).click()
 await expect(assistant.getByRole('alert')).toContainText('Your request is back in the text box')
 await expect(draft).toHaveValue('Add a daily chore to clear one tote each day.')
 await expect(assistant.locator('.is-user')).toHaveCount(0)
 await assistant.getByRole('button',{name:'Send message',exact:true}).click()
 await expect(assistant.getByText('I can help organize that household chore.',{exact:true})).toBeVisible()
 await expect(assistant.locator('.is-user')).toHaveCount(1)
 expect(captured[1].messages.filter(m=>m.role==='user'&&m.content==='Add a daily chore to clear one tote each day.')).toHaveLength(1)
})

test('Chart the Course starts and speaks with one tap while Today stays visible',async({page},testInfo)=>{
 await page.clock.setFixedTime(new Date(`${dateKey()}T12:00:00Z`))
 const spoken=[],saved=[]
 await page.addInitScript(()=>{
  localStorage.setItem('brevity_el_voice_v1','chosen-meeting-voice')
  window.RTCPeerConnection=class {
   connectionState='new'; addTrack(){}; createDataChannel(){return this.channel={readyState:'open',send(){},close(){}}}
   async createOffer(){return {type:'offer',sdp:'v=0\r\n'}}
   async setLocalDescription(){}
   async setRemoteDescription(){this.connectionState='connected';setTimeout(()=>this.channel.onopen?.(),0)}
   close(){this.connectionState='closed'}
  }
 })
 const wav=Buffer.alloc(16044);wav.write('RIFF',0);wav.writeUInt32LE(16036,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(16000,40)
 await page.route('**/elevenlabs-tts',async route=>{spoken.push(route.request().postDataJSON());await route.fulfill({contentType:'audio/wav',body:wav})})
 await page.route('**/.netlify/functions/evening-recap-voice',route=>route.fulfill({contentType:'application/sdp',body:'v=0\r\n'}))
 await page.route('**/.netlify/functions/meeting-recordings*',async route=>{if(route.request().method()==='PUT')saved.push(route.request().postDataJSON());await route.fulfill({json:{saved:true,meetings:[]}})})
 await page.reload();await expect(page.locator('.today-dashboard')).toBeVisible();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:/Start Chart the Course/}).click()
 const session=page.getByRole('region',{name:'Chart the Course conversation'})
 await expect(session).toBeVisible();await expect(page.locator('.today-dashboard')).toBeVisible()
 await expect(page.getByRole('region',{name:'Today’s Outcomes'})).toBeVisible()
 await expect(page.getByRole('heading',{name:'Remember the plan. Start together.'})).toHaveCount(0)
 await expect.poll(()=>spoken.length).toBe(1)
 expect(spoken[0].voiceId).toBe('chosen-meeting-voice');expect(spoken[0].text).toContain('Protect the household rhythm')
 await expect(session.getByRole('button',{name:'Stop recording',exact:true})).toBeVisible()
 await session.getByRole('button',{name:'Stop recording',exact:true}).click()
 await expect.poll(()=>saved.some(x=>x.title==='Chart the Course'&&x.transcript.includes('Protect the household rhythm'))).toBe(true)
 await expect(page.locator('.today-dashboard')).toBeVisible()
})


test('Cash Forecast separates current cash from outstanding expenses and pending activity',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value)
  finance.accounts[0].balance=4500;finance.accounts[0].plaidCurrentBalance=4600
  finance.transactions=[{id:'hoa',name:'HOA Dues',type:'expense',amount:1375,acct:'a1',freq:'once',start:dateKey()}]
  records.lslj_finance_v9.value=JSON.stringify(finance)
  records.plaid_actuals_cache.value=JSON.stringify([{id:'pending-fuel',accountId:'plaid-operating',name:'Fuel hold',amount:100,date:dateKey(),pending:true}])
  await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await page.getByText('Projection details & forecast help',{exact:true}).click()
  const summary=page.getByRole('region',{name:'Current and projected cash'})
  await expect(summary).toBeVisible()
  await expect(summary).toContainText('$4,600.00')
  await expect(summary).toContainText('$3,125.00')
  await page.getByRole('button',{name:/^(Show|Hide) bank activity for /}).click()
  await expect(summary).toContainText('−$100.00')
  await expect(summary).toContainText('−$1,375.00')
  await expect(summary).toContainText('$3,125.00')
  await summary.getByText('What is included in today’s projection?',{exact:true}).click()
  await expect(summary).toContainText('HOA Dues: not matched — included in projection')
})

test('Cash Forecast uses available cash without subtracting stale pending holds again',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value)
  finance.accounts[0].balance=4500;finance.accounts[0].plaidCurrentBalance=4600;finance.accounts[0].plaidAvailableBalance=4300
  finance.transactions=[{id:'hoa',name:'HOA Dues',type:'expense',amount:1375,acct:'a1',freq:'once',start:dateKey()}]
  records.lslj_finance_v9.value=JSON.stringify(finance)
  records.plaid_actuals_cache.value=JSON.stringify([{id:'pending-fuel',accountId:'plaid-operating',name:'Fuel hold',amount:100,date:dateKey(),pending:true}])
  await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await page.getByText('Projection details & forecast help',{exact:true}).click()
  const summary=page.getByRole('region',{name:'Current and projected cash'})
  await expect(summary).toBeVisible()
  await expect(summary).toContainText('$4,300.00')
  await expect(summary).toContainText('$2,925.00')
  await page.getByRole('button',{name:/^(Show|Hide) bank activity for /}).click()
  await expect(summary).toContainText('+$0.00')
  await expect(summary).toContainText('Last saved available balance')
  await expect(summary).toContainText('Estimated forecast:')
  await expect(summary).toContainText('−$1,375.00')
  await expect(summary).toContainText('$2,925.00')
  await summary.getByText('What is included in today’s projection?',{exact:true}).click()
  await expect(summary).toContainText('HOA Dues: not matched — included in projection')
  await expect(summary).toContainText('Fuel hold: −$100.00 — reference only; no additional adjustment')
})

test('Enhancements captures a spoken idea and screenshot, then shares discussion and manager updates',async({page},testInfo)=>{
  const {createEnhancementRepository}=await import('../netlify/lib/enhancement-requests.mjs')
  const {createEnhancementHandler}=await import('../netlify/functions/enhancement-requests.mjs')
  const records=new Map(),versions=new Map()
  const store={async get(key){return structuredClone(records.get(key)||null)},async getWithMetadata(key){return records.has(key)?{data:structuredClone(records.get(key)),etag:String(versions.get(key)||0)}:null},async setJSON(key,value,options={}){if(options.onlyIfNew&&records.has(key)||options.onlyIfMatch&&options.onlyIfMatch!==String(versions.get(key)||0))return {modified:false};records.set(key,structuredClone(value));versions.set(key,(versions.get(key)||0)+1);return {modified:true}},async list({prefix}){return {blobs:[...records.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}}
  let member='Larry'
  const repo=createEnhancementRepository({store,root:'e2e/'})
  const handler=createEnhancementHandler({authenticate:async()=>({member,role:member==='Larry'?'admin':'member'}),repository:()=>repo,draft:async()=>({title:'Meal prep reminders the night before',area:'Meals'})})
  await page.route('**/.netlify/functions/enhancement-requests*',async route=>{const url=new URL(route.request().url());const result=await handler({httpMethod:route.request().method(),queryStringParameters:Object.fromEntries(url.searchParams),body:route.request().postData()||''});await route.fulfill({status:result.statusCode,headers:result.headers,body:result.body})})
  await page.route('**/.netlify/functions/finance-meeting-transcribe*',route=>route.fulfill({json:{text:'Remind me tonight if tomorrow’s dinner needs to thaw.'}}))
  async function board(){await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Enhancements',exact:true}).click();await closeMenuIfMobile(page,testInfo);await expect(page.getByRole('heading',{name:'Enhancements',exact:true})).toBeVisible()}
  await board();await page.getByRole('button',{name:'Share an idea',exact:true}).click()
  await page.getByRole('button',{name:'Speak your idea',exact:true}).click();await page.getByRole('button',{name:'Stop and transcribe',exact:true}).click()
  await expect(page.getByLabel('Title',{exact:true})).toHaveValue('Meal prep reminders the night before')
  await expect(page.getByLabel('Your idea',{exact:true})).toHaveValue(/tomorrow’s dinner/)
  await page.getByLabel('Attach a screenshot (optional)',{exact:true}).setInputFiles('public/icons/icon-192x192.png')
  await expect(page.getByRole('img',{name:'Screenshot to attach'})).toBeVisible()
  await page.getByRole('button',{name:'Submit request',exact:true}).click()
  await expect(page.getByRole('region',{name:'Request details'})).toContainText('Received')
  await page.getByRole('button',{name:'View screenshot',exact:true}).click();await expect(page.getByRole('img',{name:'Screenshot for Meal prep reminders the night before'})).toBeVisible()
  await page.getByLabel('Add a comment',{exact:true}).fill('A reminder after dinner would help.');await page.getByRole('button',{name:'Post comment',exact:true}).click();await expect(page.getByRole('region',{name:'Request details'})).toContainText('A reminder after dinner would help.')
  member='Terica'
  await page.route('**/.netlify/functions/household-auth?action=session',route=>route.fulfill({json:{authenticated:true,member,role:'member',bootstrapRequired:false}}))
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible();await board()
  await page.getByRole('button',{name:'Meal prep reminders the night before',exact:true}).click()
  await page.getByText('Manage status & priority',{exact:true}).click();await page.getByLabel('Status',{exact:true}).selectOption('Planned');await page.getByLabel('Priority',{exact:true}).selectOption('High');await page.getByLabel('Update note',{exact:true}).fill('Include in our next review.');await page.getByRole('button',{name:'Save update',exact:true}).click()
  await expect(page.getByRole('region',{name:'Request details'}).locator('.enh-status')).toHaveText('Planned')
  member='Nyla';await page.reload();await expect(page.locator('.app-shell')).toBeVisible();await board()
  await page.getByRole('button',{name:'Meal prep reminders the night before',exact:true}).click();await expect(page.getByText('Manage status & priority',{exact:true})).toHaveCount(0)
  await page.getByRole('region',{name:'Request details'}).getByRole('button',{name:'Support · 1',exact:true}).click();await expect(page.getByRole('region',{name:'Request details'}).getByRole('button',{name:'Supported · 2',exact:true})).toBeVisible()
  await page.screenshot({path:`test-results/enhancements-${testInfo.project.name}.png`})
})

test('Settings archives browse Finance and Meals history',async({page},testInfo)=>{
 const requests=[]
 await page.route('**/.netlify/functions/household-archive*',async route=>{
  const query=new URL(route.request().url()).searchParams;requests.push(Object.fromEntries(query))
  const kind=query.get('kind'),date=query.get('from')||'2026-10-08'
  await route.fulfill({json:{cutoff:'2025-10-09',rows:[{id:'saved',date,kind,title:kind==='meals'?'Saved menu':'HOA dues',coverage:'Saved source record',details:kind==='meals'?{menu:{dinner:{name:'Original family roast',ingredients:['Carrots']}}}:{status:'Posted',amount:'$1,375.00'}}]}})
 })
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await openSettingsSection(page)
 await page.getByRole('button',{name:'Browse archive history',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Household history archive'})).toBeVisible()
 await page.getByLabel('Records',{exact:true}).selectOption('finance');await page.getByRole('button',{name:'Search history',exact:true}).click()
 await page.getByRole('button',{name:/2026-10-08.*HOA dues/}).click();await expect(page.getByRole('article')).toContainText('Posted')
 await page.getByRole('button',{name:'Return to Household history',exact:true}).click()
 await expect(page.getByRole('region',{name:'Household archive'})).toHaveCount(0)
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Health & Nutrition',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Meal Plan',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await openSettingsSection(page)
 await page.getByRole('button',{name:'Browse archive history',exact:true}).click()
 await page.getByLabel('Records',{exact:true}).selectOption('meals');await page.getByRole('button',{name:'Search history',exact:true}).click()
 await page.getByRole('button',{name:'This date last year',exact:true}).click()
 await expect(page.getByLabel('From',{exact:true})).toHaveValue('2025-10-09')
 await page.getByRole('button',{name:/2025-10-09.*Saved menu/}).click()
 await expect(page.getByRole('heading',{name:'Original family roast'})).toBeVisible()
 expect(requests.some(x=>x.kind==='meals'&&x.from==='2025-10-09'&&x.to==='2025-10-09')).toBe(true)
})


test('ordinary app refresh never requests a paid Plaid update',async({page})=>{
  const requests=[]
  page.on('request',request=>{if(/\/plaid-(accounts|transactions)/.test(request.url()))requests.push(new URL(request.url()))})
  await page.reload()
  await expect(page.locator('.today-dashboard')).toBeVisible()
  await expect.poll(()=>requests.some(url=>url.pathname.endsWith('/plaid-transactions'))).toBe(true)
  await expect.poll(()=>requests.some(url=>url.pathname.endsWith('/plaid-accounts'))).toBe(true)
  await page.getByRole('button',{name:'Refresh all',exact:true}).click()
  await expect.poll(()=>requests.filter(url=>url.pathname.endsWith('/plaid-accounts')).length).toBeGreaterThanOrEqual(2)
  expect(requests.filter(url=>url.searchParams.get('live')==='1'||url.searchParams.get('refresh')==='1')).toEqual([])
})

test('cash forecast bank visibility never changes balances or double counts posted income',async({page},testInfo)=>{
 const today=dateKey(),updatedAt=new Date().toISOString()
 const oldDate=new Date(Date.parse(`${today}T12:00:00Z`)-10*86400000).toISOString().slice(0,10)
 const finance={calendarDataVersion:6,accounts:[{id:'cash',name:'Operating Account',type:'checking',balance:4600,plaidCurrentBalance:4600,plaidAccountId:'bank',plaidType:'depository',plaidSubtype:'checking'}],transactions:[
  {id:'pay',name:'JS CRH Oldcastle Income',acct:'cash',type:'income',amount:800,freq:'once',start:today},
  {id:'hoa',name:'HOA Dues',acct:'cash',type:'expense',amount:1375,freq:'once',start:today},
  {id:'old-pay',name:'Unmatched historical payroll',acct:'cash',type:'income',amount:60000,freq:'once',start:oldDate},
 ]}
 const actuals=[{id:'pay-bank',merchant_name:'Online transfer',name:'Telephone OLB Credit Transfer from 849 to 200 JS Old Castle Income',accountId:'bank',amount:-1000,date:today,pending:false}]
 const records=Object.fromEntries(Object.entries({lslj_finance_v9:finance,plaid_actuals_cache:actuals}).map(([key,value])=>[key,{key,value:JSON.stringify(value),version:1,updatedAt}]))
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:updatedAt}}))
 await page.reload()
 await expect(page.locator('.today-dashboard')).toBeVisible()
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Finance',exact:true}).click()
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click()
 await closeMenuIfMobile(page,testInfo)
 await page.getByText('Projection details & forecast help',{exact:true}).click()

 const balances=page.getByRole('region',{name:'Current and projected cash'})
 await expect(balances).toContainText('$4,600.00')
 await expect(balances).toContainText('$3,225.00')
 if(testInfo.project.name!=='iphone')await expect(page.locator('.cal-cell.is-today')).toContainText('$3,225.00')
 await expect(balances).toContainText('Last saved bank balance')
 await expect(balances).toContainText('Excluded from today’s projection')
 await page.getByRole('button',{name:/^(Show|Hide) bank activity for /}).click()
 await expect(balances).toContainText('$4,600.00')
 await expect(balances).toContainText('$3,225.00')
 if(testInfo.project.name!=='iphone')await expect(page.locator('.cal-cell.is-today')).toContainText('$3,225.00')
 await page.getByRole('button',{name:/^(Show|Hide) bank activity for /}).click()
 await expect(balances).toContainText('$3,225.00')
})

test('Meal Ideas compares ingredients, images and per-serving macros then saves only the selected recipe',async({page},testInfo)=>{
 const ideas=['Sandwich shop','Sandwich shop','Bistro','Bistro','Steakhouse','Steakhouse'].map((style,index)=>({id:`idea-${index+1}`,name:`Chicken option ${index+1}`,style,description:'Chicken with potatoes',prepMinutes:5,cookMinutes:15,totalMinutes:20,ingredients:['150 g chicken breast','5 g olive oil'],instructions:['Cook chicken thoroughly.'],extras:['5 g olive oil'],assumptions:['Boneless chicken'],macros:{calories:210,proteinGrams:31,carbohydrateGrams:0,fatGrams:9},image:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="60" height="40"%3E%3Crect width="60" height="40" fill="gold"/%3E%3C/svg%3E',imageState:'ready'}))
 let generated=null,saves=0
 await page.route('**/.netlify/functions/meal-ideas-background',async route=>{generated=route.request().postDataJSON();await route.fulfill({status:202,json:{accepted:true}})})
 await page.route('**/.netlify/functions/meal-ideas?*',route=>route.fulfill({json:{state:'ready',ideas}}))
 await page.route('**/.netlify/functions/meal-plans',async route=>{
  if(route.request().method()!=='POST')return route.fallback()
  const body=route.request().postDataJSON();expect(body.action).toBe('save-idea');expect(body.ideaId).toBe('idea-1');saves++
  await route.fulfill({status:201,json:{meal:{...ideas[0],id:'saved-chicken',mealType:'meal',image:'/.netlify/functions/meal-images?id=saved'}}})
 })
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Health & Nutrition',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Meal Plan',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Meal Ideas',exact:true}).click()
 await expect(page.getByRole('button',{name:'Speak your ingredients',exact:true})).toBeVisible()
 await page.getByLabel('Ingredients you have', {exact:true}).fill('Chicken breast and potatoes')
 await page.getByLabel('Time available').selectOption('30')
 await page.getByRole('button',{name:'Show me meal ideas',exact:true}).click()
 await expect(page.locator('.meal-idea-card')).toHaveCount(6)
 expect(generated.ingredients).toBe('Chicken breast and potatoes');expect(generated.maxMinutes).toBe(30);expect(saves).toBe(0)
 const card=page.locator('.meal-idea-card').first()
 await expect(card).toContainText('Sandwich shop');await expect(card).toContainText('210');await expect(card.getByRole('img')).toBeVisible()
 await card.locator('summary').click();await expect(card).toContainText('Cook chicken thoroughly.')
 await card.getByRole('button',{name:'Save to Meal Library',exact:true}).click()
 await expect(card).toContainText('Saved to Meal Library.');expect(saves).toBe(1)
 await expect(card.getByRole('button',{name:'Plan this meal with Brevity',exact:true})).toBeVisible()
})

test('button approval needs no typing and failed apply can be retried',async({page},testInfo)=>{
 let attempts=0
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=execute',async route=>{
  const body=route.request().postDataJSON();expect(body.confirmation).toBe('CONFIRM');attempts++
  if(attempts===1)return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({error:'Household data changed after your review. Refresh and try again.'})})
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({audit:{id:'apply-test',summary:'Reviewed change saved',taskLinks:[]}})})
 })
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('brevity-action-review-requested',{detail:{proposal:{id:'apply-test',summary:'Remove one reviewed schedule occurrence',risk:'strong-confirmation',operations:[{id:'op-1',description:'Cancel one occurrence only',domain:'planning',risk:'strong-confirmation',type:'household.schedule.block.delete',targetDate:'2026-10-10',targetId:'test-block',payload:{},defaultScope:'this-item',allowedScopes:['this-item']}]}}})))
 const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
 const apply=review.getByRole('button',{name:'Apply approved changes'})
 await expect(review.getByPlaceholder('CONFIRM')).toHaveCount(0)
 await expect(apply).toBeEnabled()
 expect(attempts).toBe(0)
 await expect(review).toHaveJSProperty('scrollWidth',await review.evaluate(el=>el.clientWidth))
 await page.screenshot({path:testInfo.outputPath('button-approval.png'),fullPage:true})
 await apply.click()
 await expect(review.getByRole('alert')).toContainText('Household data changed after your review.')
 await expect(apply).toBeEnabled()
 await apply.click()
 await expect(review).not.toBeVisible()
 expect(attempts).toBe(2)
})

test('daily briefing opens from notification and acknowledges the saved plan',async({page})=>{
  let acknowledged=false
  await page.route('**/.netlify/functions/daily-briefing',async route=>{
    if(route.request().method()==='POST'){const body=route.request().postDataJSON();expect(body.action).toBe('acknowledge');expect(body.revision).toBe('brief-v2');acknowledged=true;return route.fulfill({json:{ok:true}})}
    return route.fulfill({json:{brief:{member:'Larry',date:dateKey(),items:[{id:'task-1',title:'Prepare dinner',time:'17:00',endTime:'18:00',owners:['Larry'],progress:'Scheduled'}],gaps:[],sources:{}},revision:'brief-v2',acknowledged,acknowledgedAt:acknowledged?new Date().toISOString():'',household:[],finance:null}})
  })
  await page.goto('/?briefing=1#daily-briefing')
  const briefing=page.getByRole('region',{name:'Daily briefing'})
  await expect(briefing.getByText('Prepare dinner',{exact:true})).toBeVisible()
  await briefing.getByRole('button',{name:'I’ve reviewed my day'}).click()
  await expect(briefing.getByRole('button',{name:'Day acknowledged'})).toBeDisabled()
  await expect(briefing.getByText('Daily financial analysis',{exact:true})).toHaveCount(0)
})

test('Revelation Vault captures exact wording and develops a private draft before sharing',async({page},testInfo)=>{
  let saved=false,developed=false,reflected=false
  const discovery={id:'rv-test-A1',externalId:'A1',collectionId:'rv-test',quote:'Preserve this exact insight.',cluster:'Personal insight',speaker:'Member',authorName:'Larry',scripture:[],pillars:[],status:'To develop',reflection:'',sourceLabel:'Direct capture'}
  await page.route('**/.netlify/functions/revelation-vault?**',async route=>{
    const url=new URL(route.request().url()),body=route.request().method()==='POST'?route.request().postDataJSON():null
    if(body?.action==='preview')return route.fulfill({json:{id:'rv-test',title:body.title,count:1,scope:'full supplied text',quotes:[body.text]}})
    if(body?.action==='import'){expect(body.text).toBe(discovery.quote);saved=true;return route.fulfill({json:{id:'rv-test'}})}
    if(body?.action==='reflect'){expect(body.reflection).toBe('My separate reflection.');reflected=true;return route.fulfill({json:{ok:true}})}
    if(body?.action==='develop'){expect(body.discoveryIds).toEqual([discovery.id]);return route.fulfill({json:{id:'dev-1',state:'queued'}})}
    if(url.searchParams.has('job'))return route.fulfill({json:{id:'dev-1',state:'ready',mode:'develop'}})
    if(body?.action==='accept-job'){developed=true;return route.fulfill({json:{ok:true}})}
    return route.fulfill({json:{owner:'Larry',revision:saved?1:0,collections:saved?[{id:'rv-test',title:'A preserved teaching',date:dateKey(),scope:'full supplied text'}]:[],discoveries:saved?[{...discovery,reflection:reflected?'My separate reflection.':''}]:[],drafts:developed?[{id:'dev-1',title:'Expand this insight',text:'A separately developed teaching draft.',discoveryIds:[discovery.id],createdAt:new Date().toISOString()}]:[],jobStatuses:[],acceptedJobs:developed?['dev-1']:[]}})
  })
  await openMenuIfMobile(page,testInfo)
  await page.locator('#primary-navigation-drawer').getByRole('button',{name:'Ministry & Fellowship',exact:true}).click()
  await page.locator('#primary-navigation-drawer').getByRole('button',{name:'Revelation Vault',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await expect(page.getByRole('heading',{name:'Revelation & Content Vault'})).toBeVisible()
  await page.getByRole('button',{name:'Capture revelation',exact:true}).click()
  const modal=page.getByRole('dialog',{name:'Capture revelation'})
  await modal.getByLabel('Collection title').fill('A preserved teaching')
  await modal.getByLabel('Your insight',{exact:true}).fill(discovery.quote)
  await modal.getByRole('button',{name:'Preview import'}).click()
  await expect(modal.locator('blockquote')).toHaveText(discovery.quote)
  await modal.getByRole('button',{name:'Save to vault'}).click()
  await expect(modal).toHaveCount(0)
  await page.getByRole('button',{name:discovery.quote,exact:true}).click()
  await page.getByLabel('Your reflection',{exact:true}).fill('My separate reflection.')
  await page.getByRole('button',{name:'Save reflection'}).click()
  await page.getByRole('button',{name:'Select visible (up to 40)'}).click()
  await page.getByLabel('Ask Brevity',{exact:true}).fill('Expand this insight')
  await page.getByRole('button',{name:'Develop selected insights'}).click()
  await expect(page.getByText('A separately developed teaching draft.',{exact:true})).toBeVisible({timeout:15000})
  await expect(page.getByRole('button',{name:discovery.quote,exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Review for Sermon Workspace'}).click()
  const review=page.getByRole('dialog',{name:'Review shared sermon draft'})
  await expect(review).toContainText('become visible to members')
  await review.getByRole('button',{name:'Keep private'}).click()
  await expect(review).toHaveCount(0)
  expect(reflected).toBe(true)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true)
})


test('Evening Recap starts inline and keeps Today items available',async({page},testInfo)=>{
 await page.clock.setFixedTime(new Date(`${dateKey()}T23:00:00Z`))
 const spoken=[],saved=[],voice=[]
 await page.addInitScript(()=>{
  localStorage.setItem('brevity_el_voice_v1','chosen-meeting-voice')
  window.RTCPeerConnection=class {
   connectionState='new'; addTrack(){}; createDataChannel(){return this.channel={readyState:'open',send(){},close(){}}}
   async createOffer(){return {type:'offer',sdp:'v=0\r\n'}}
   async setLocalDescription(){}
   async setRemoteDescription(){this.connectionState='connected';setTimeout(()=>this.channel.onopen?.(),0)}
   close(){this.connectionState='closed'}
  }
 })
 const wav=Buffer.alloc(16044);wav.write('RIFF',0);wav.writeUInt32LE(16036,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(16000,40)
 await page.route('**/elevenlabs-tts',async route=>{spoken.push(route.request().postDataJSON());await route.fulfill({contentType:'audio/wav',body:wav})})
 await page.route('**/.netlify/functions/evening-recap-voice',route=>{voice.push(route.request().postDataJSON());return route.fulfill({contentType:'application/sdp',body:'v=0\r\n'})})
 await page.route('**/.netlify/functions/meeting-recordings*',async route=>{if(route.request().method()==='PUT')saved.push(route.request().postDataJSON());await route.fulfill({json:{saved:true,meetings:[]}})})
 await page.reload();await expect(page.locator('.today-dashboard')).toBeVisible();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:/Start Evening Recap/}).click()
 const session=page.getByRole('region',{name:'Evening Recap conversation'})
 await expect(session).toBeVisible();await expect(page.locator('.today-dashboard')).toBeVisible()
 await expect(page.getByRole('region',{name:'Today’s Outcomes'})).toBeVisible()
 await expect(page.getByRole('heading',{name:'Remember the plan. Start together.'})).toHaveCount(0)
 await expect.poll(()=>voice.length).toBe(1);expect(voice[0].mode).toBe('evening')
 await expect(session.getByRole('button',{name:'Stop recording',exact:true})).toBeVisible()
 await session.getByRole('button',{name:'Stop recording',exact:true}).click()
 await expect.poll(()=>saved.some(x=>x.title==='Evening Recap')).toBe(true)
 await expect(page.locator('.today-dashboard')).toBeVisible()
})

test('Completion inbox stages exact project sign-off without saving before confirmation',async({page},testInfo)=>{
 const prepared=[],writes=[]
 await page.route('**/.netlify/functions/completion-signoffs',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({items:[{id:'review-project',kind:'project',title:'Garden completion',submittedBy:'Javin',submittedAt:'2026-10-14T16:00:00Z',details:['Inspect completed gate'],version:7}],unavailable:[]})}))
 page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))writes.push(request)})
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible();await closeMenuIfMobile(page,testInfo)
 await openSettingsSection(page,'Pending approvals')
 const inbox=page.getByRole('region',{name:'Completion notifications'})
 await inbox.getByRole('button',{name:'Sign-off requests · 1',exact:true}).click()
 await expect(inbox).toContainText('Projects: your sign-off is required.')
 await inbox.getByRole('button',{name:'Review sign-off',exact:true}).click()
 await expect(page.locator('.brevity-action-review')).toContainText('Garden completion')
 expect(prepared).toHaveLength(1);expect(prepared[0]).toMatchObject({expectedVersion:7,operation:{type:'project.review',targetId:'review-project',payload:{action:'approve'}}});expect(writes).toHaveLength(0)
})

test('Scenario Modeling edits recovery assumptions without realizing hypothetical cash',async({page},testInfo)=>{
  await page.clock.setFixedTime(new Date('2026-10-15T12:00:00Z'))
  const prepared=[],executed=[]
  page.on('request',r=>{if(r.url().includes('action=prepare-direct'))prepared.push(r.postDataJSON());if(r.url().includes('action=execute'))executed.push(r)})
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Scenario Modeling',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.locator('.scenario-legacy > summary').click()
  const workspace=page.locator('.recovery-workspace')
  await expect(workspace.getByRole('heading',{name:'Household Financial Recovery',exact:true})).toBeVisible()
  const comparison=page.getByRole('region',{name:'Return-to-work scenario comparison'})
  await expect(comparison).toContainText('$14,604.09')
  await expect(comparison).toContainText('$22,604.09')
  await expect(comparison).toContainText('$29,604.09')
  await expect(comparison).toContainText('$22,104.09')
  await expect(workspace.getByRole('button',{name:/^conservative/i})).toHaveCount(0)
  await comparison.getByRole('button',{name:/^Larry and Lorenzo — Vizient/}).click()
  await expect(workspace.getByRole('textbox',{name:'Scenario name',exact:true})).toHaveValue('Larry and Lorenzo — Vizient')
  await expect(workspace.locator('tbody')).toContainText('Texas living and travel allocation')
  await expect(workspace).toContainText('The worksheet balance falls below zero.')
  await workspace.getByRole('combobox',{name:'Named scenario',exact:true}).selectOption('household-financial-recovery-001')
  await expect(workspace).toContainText('No hypothetical income is realized cash.')
  await expect(workspace).toContainText('$14,104.09')
  await expect(workspace).toContainText('$13,606')
  await expect(workspace.locator('tbody tr').first()).toContainText('$15,000')
  await expect(workspace.locator('tbody tr').first()).toContainText('$7,500')
  await expect(workspace.getByRole('button',{name:'Pay-period forecast',exact:true})).toBeDisabled()
  await expect(workspace).toContainText('Monthly what-if: no payday assumed.')
  await workspace.getByText('Assumptions and timing',{exact:true}).click()
  await workspace.getByLabel('Hypothetical first payday',{exact:true}).fill('2026-11-06')
  await workspace.getByLabel('Hypothetical tax payment date',{exact:true}).fill('2026-11-30')
  await expect(workspace.locator('tbody tr').first()).toContainText('$15,000')
  await expect(workspace.locator('tbody tr').first()).toContainText('$30,000')
  await workspace.getByRole('button',{name:'Pay-period forecast',exact:true}).click()
  await expect(workspace.locator('tbody')).toContainText('2026-11-06')
  await expect.poll(()=>page.locator('.app-main').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  await workspace.getByRole('button',{name:'Review & save scenario',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(dialog).toBeVisible()
  expect(prepared.at(-1).operation.type).toBe('forecast.update')
  expect(JSON.parse(prepared.at(-1).operation.payload.recoveryJson).firstPayDate).toBe('2026-11-06')
  expect(executed).toHaveLength(0)
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
  expect(executed).toHaveLength(0)
})

test('Scenario Modeling edits recovery assumptions for all October 15 opportunities',async({page},testInfo)=>{
  const prepared=[],executed=[]
  page.on('request',r=>{if(r.url().includes('action=prepare-direct'))prepared.push(r.postDataJSON());if(r.url().includes('action=execute'))executed.push(r)})
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Scenario Modeling',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.locator('.scenario-legacy > summary').click()
  const workspace=page.locator('.recovery-workspace')
  await workspace.getByRole('button',{name:'October 15 opportunities',exact:true}).click()
  const comparison=page.getByRole('region',{name:'Return-to-work scenario comparison'})
  await expect(comparison.locator('.work-scenario-comparison > button')).toHaveCount(8)
  await expect(comparison).toContainText('$12,726.97')
  await expect(workspace.locator('tbody')).toContainText('-$2,717.94')
  await expect(workspace.locator('tbody tr').last()).toContainText('$30,579.32')
  const select=workspace.getByRole('combobox',{name:'Named scenario',exact:true})
  for(const [id,monthly] of [['vcu-60','$13,283.60'],['vcu-75','$14,953.47'],['ykk-125','$13,294.30'],['ykk-140','$14,097.12'],['wipro','$18,378.86'],['bose','$14,782.20']]) {
    await select.selectOption(`recovery-oct15-${id}`)
    await expect(workspace.locator('tbody')).toContainText(monthly)
  }
  await select.selectOption('recovery-oct15-expedite')
  await expect(workspace.getByLabel('Gross compensation',{exact:true})).toHaveValue('')
  await expect(workspace.locator('tbody tr').last()).toContainText('Awaiting compensation')
  await workspace.getByLabel('Gross compensation',{exact:true}).fill('55')
  await expect(workspace.locator('tbody tr').last()).toContainText('$30,579.32')
  await workspace.getByLabel('Added monthly job costs',{exact:true}).fill('500')
  await expect(workspace.locator('tbody tr').last()).toContainText('$23,579.32')
  await expect.poll(()=>page.locator('.app-main').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  await workspace.getByRole('button',{name:'Review & save scenario',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(dialog).toBeVisible()
  expect(prepared.at(-1).operation.targetId).toBe('recovery-oct15-expedite')
  const assumptions=JSON.parse(prepared.at(-1).operation.payload.recoveryJson)
  expect(assumptions.worksheet.opportunity.gross).toBe(55)
  expect(assumptions.worksheet.opportunity.costs).toBe(500)
  expect(assumptions.worksheet.rows.find(r=>r.id==='cash-2026-11').amount).toBe(6604.09)
  expect(executed).toHaveLength(0)
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
  expect(executed).toHaveLength(0)
})

test('Scenario Modeling edits recovery assumptions from worksheet and attaches general images',async({page},testInfo)=>{
  const prepared=[],images=[]
  page.on('request',r=>{if(r.url().includes('action=prepare-direct'))prepared.push(r.postDataJSON())})
  await page.route('**/.netlify/functions/brevity-assistant',route=>{images.push(route.request().postDataJSON());return route.fulfill({json:{message:'Image analyzed as hypothetical source evidence. No records changed.'}})})
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Scenario Modeling',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.locator('.scenario-legacy > summary').click()
  const workspace=page.locator('.recovery-workspace')
  await workspace.getByRole('combobox',{name:'Named scenario',exact:true}).selectOption('recovery-household-worst-case-002')
  await expect(workspace).toContainText('$39,386.17')
  await expect(workspace).toContainText('Nyla must find 2nd remote opportunity')
  await expect(workspace).toContainText('LSTS income tax payoff')
  await workspace.getByText('Source interpretation and uncertainties',{exact:true}).click()
  await expect(workspace).toContainText('labeled 2028')
  await workspace.getByRole('button',{name:'Review & save scenario',exact:true}).click()
  const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
  await expect(review).toBeVisible()
  expect(JSON.parse(prepared.at(-1).operation.payload.recoveryJson).worksheet.rows).toHaveLength(21)
  await review.getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
  await page.getByRole('button',{name:'Open Brevity Assistant',exact:true}).click()
  const assistant=page.locator('.brevity-assistant-drawer')
  await assistant.locator('input[type=file]').setInputFiles({name:'financial-worksheet.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1X8AAAAASUVORK5CYII=','base64')})
  await expect(assistant.getByAltText('Attached image: financial-worksheet.png')).toBeVisible()
  await assistant.getByRole('button',{name:'Remove image',exact:true}).click()
  await expect(assistant.getByAltText('Attached image: financial-worksheet.png')).toHaveCount(0)
  await assistant.locator('input[type=file]').setInputFiles({name:'financial-worksheet.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1X8AAAAASUVORK5CYII=','base64')})
  await assistant.getByRole('button',{name:'Send message',exact:true}).click()
  await expect(assistant).toContainText('Image analyzed as hypothetical source evidence.')
  expect(images[0].image.mimeType).toBe('image/png')
  expect(images[0].messages.at(-1).content).toContain('Analyze this image')
  await expect(assistant.getByAltText('Attached image: financial-worksheet.png')).toHaveCount(0)
  await expect.poll(()=>page.locator('.app-main').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
})

test('Household check-in saves owned updates and prepares a Thursday meeting without operating writes',async({page},testInfo)=>{
 if(process.env.PREVIEW_BASE_URL){const unauthenticated=await page.request.get('/.netlify/functions/household-checkin');expect(unauthenticated.status()).toBe(401)}
 const source={member:'Larry',date:'2026-10-15',revision:'checkin-source-1',focus:'Interview readiness',items:[{id:'assignment:resume',title:'Update resume',kind:'assignment'}],sources:{plan:'available'}}
 let record=null;const posts=[]
 await page.route('**/.netlify/functions/household-checkin',async route=>{
  if(route.request().method()==='POST'){const b=route.request().postDataJSON();posts.push(b);record={member:'Larry',version:(record?.version||0)+1,response:b.response,submittedAt:b.action==='submit'?'2026-10-15T19:00:00Z':'',history:[{version:1,action:b.action,by:'Larry',at:'2026-10-15T19:00:00Z'}]};return route.fulfill({json:{ok:true,record}})}
  return route.fulfill({json:{source,record,status:record?.submittedAt?'Submitted':'Not submitted',meeting:{tomorrow:'2026-10-16',statuses:[{member:'Larry',status:record?.submittedAt?'Submitted':'Not submitted'},{member:'Lorenzo',status:'Missing · overdue'}],notice:'Self-reported updates are not verified completion.',method:'Exact-title grouping · semantic review pending',groups:[],responses:[],weekend:[],weekendDate:source.date}}})
 })
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible();await openTodayDetails(page)
 await closeMenuIfMobile(page,testInfo)
 const panel=page.locator('#household-checkin');await panel.locator(':scope > summary').click();await expect(panel.getByRole('heading',{name:'Larry’s update · 2026-10-15'})).toBeVisible()
 await panel.getByLabel('Progress for Update resume',{exact:true}).selectOption('in-progress')
 await panel.getByLabel('Today’s focus update',{exact:true}).fill('Resume draft ready; need proofreading')
 for(let i=1;i<=3;i++){await panel.getByLabel(`Priority ${i}`,{exact:true}).fill(['Resume review','Family dinner','Budget review'][i-1]);await panel.getByLabel(`Expected result ${i}`,{exact:true}).fill(`Complete outcome ${i}`)}
 await panel.getByLabel('Weekend ideas',{exact:true}).fill('Park and family picnic')
 await panel.getByLabel('Weekend availability',{exact:true}).fill('Saturday afternoon')
 await panel.getByRole('button',{name:'Save check-in draft',exact:true}).click();await expect(panel.getByRole('status')).toHaveText('Draft saved.')
 await panel.getByRole('button',{name:'Submit my check-in',exact:true}).click();await expect(panel.getByRole('status')).toHaveText('Your check-in is submitted for the meeting.')
 expect(posts).toHaveLength(2);expect(posts[1].member).toBe('Larry');expect(posts[1].response.priorities).toHaveLength(3);expect(posts[1].response.weekend.ideas).toBe('Park and family picnic')
 await expect(panel.getByText('Missing · overdue',{exact:false})).toBeVisible()
 await expect(panel.getByText('Version 1 · submit · Larry',{exact:false})).toBeAttached()
 const overflow=await panel.evaluate(el=>el.scrollWidth>el.clientWidth+2);expect(overflow).toBe(false)
})

test('Cash Forecast planned balance excludes prior-day pending income carryover',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value)
  const prior=new Date(`${dateKey()}T12:00:00Z`);prior.setUTCDate(prior.getUTCDate()-1)
  const yesterday=prior.toISOString().slice(0,10)
  Object.assign(finance.accounts[0],{balance:6898.22,plaidCurrentBalance:6898.22,plaidAvailableBalance:6898.22})
  const income=[882.39,721.90,2791.38].map((amount,i)=>({id:`pay-${i}`,name:`Employer ${i}`,type:'income',amount,acct:'a1',freq:'once',start:yesterday}))
  finance.transactions=[...income,{id:'today-bills',name:'Today expenses',type:'expense',amount:1988.02,acct:'a1',freq:'once',start:dateKey()}]
  records.lslj_finance_v9.value=JSON.stringify(finance)
  records.plaid_actuals_cache.value=JSON.stringify(income.map((row,i)=>({id:`bank-pay-${i}`,accountId:'plaid-operating',name:row.name,amount:-row.amount,date:yesterday,pending:true})))
  let writes=0
  await page.route('**/.netlify/functions/household-state*',route=>{if(route.request().method()!=='GET')writes++;return route.fulfill({json:{records,serverTime:new Date().toISOString()}})})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await page.getByText('Projection details & forecast help',{exact:true}).click()
  const summary=page.getByRole('region',{name:'Current and projected cash'})
  await expect(summary).toContainText('$6,898.22')
  await expect(summary).toContainText('−$1,988.02')
  await expect(summary).toContainText('$4,910.20')
  await expect(summary).not.toContainText('$9,305.87')
  await expect(summary).not.toContainText('Earlier scheduled activity settling now')
  const writesBeforeToggle=writes
  await page.getByRole('button',{name:/^(Show|Hide) bank activity for /}).click()
  await expect(summary).toContainText('$4,910.20')
  await expect(summary).toContainText('Additional pending adjustment')
  expect(writes).toBe(writesBeforeToggle)
})


test('Bank status keeps explanations behind tap-friendly information and errors visible',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Dashboard',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  const status=page.locator('.plaid-connect')
  await expect(status.locator('.bank-update-menu > summary')).toBeVisible()
  await expect(status).toContainText('Bank data updated:')
  await expect(status.getByRole('region',{name:'Bank information details'})).toHaveCount(0)
  const info=status.getByRole('button',{name:'Bank information',exact:true})
  await info.click()
  const panel=status.getByRole('region',{name:'Bank information details'})
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('estimated $0.22 per connection')
  await expect(panel).toContainText('Last live bank check:')
  await info.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(info).toBeFocused()
  await page.route('**/.netlify/functions/plaid-accounts?live=1',route=>route.fulfill({status:503,json:{error:'Live balance check unavailable'}}))
  await status.locator('.bank-update-menu > summary').click();await status.getByRole('button',{name:'Request live bank update',exact:true}).click()
  await expect(status.getByRole('alert')).toContainText('Live balance check unavailable')
  await status.locator('.bank-update-menu > summary').click()
  await expect(status.getByRole('button',{name:'Request live bank update',exact:true})).toBeEnabled()
  await expect(panel).toHaveCount(0)
  await expect.poll(()=>page.locator('.app-main').evaluate(element=>element.scrollWidth-element.clientWidth)).toBeLessThanOrEqual(1)
})

test('Finance editor recovers an unrelated version conflict before review only',async({page},testInfo)=>{
 const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),attempts=[]
 finance.transactions=[{id:'water',name:'Water fixture',type:'expense',amount:260.28,acct:'a1',freq:'once',start:dateKey(),cat:'Utilities'}]
 records.lslj_finance_v9.value=JSON.stringify(finance);records.plaid_actuals_cache.value='[]'
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
 let executions=0
 page.on('request',request=>{if(request.url().includes('action=execute'))executions++})
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=prepare-direct',async route=>{
  const body=route.request().postDataJSON();attempts.push(body)
  if(attempts.length===1){records.lslj_finance_v9.version=2;finance.accounts[0].balance=900;records.lslj_finance_v9.value=JSON.stringify(finance);return route.fulfill({status:409,json:{code:'VERSION_CONFLICT',error:'Household data changed after your review. Refresh and try again.'}})}
  return route.fallback()
 })
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Transactions',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Scheduled activity',exact:true}).click()
 await page.getByRole('button',{name:'Edit Water fixture',exact:true}).click()
 await page.getByPlaceholder('0.00',{exact:true}).fill('250')
 await page.getByRole('button',{name:'Review scheduled change',exact:true}).click()
 await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
 expect(attempts.map(row=>row.expectedVersion)).toEqual([1,2])
 expect(attempts[1].operation.payload.amount).toBe(250)
 expect(executions).toBe(0)
})

test('Sermon document paste imports files without activating the draft',async({page})=>{
  const imports=[]
  await page.route('**/.netlify/functions/sermon-notes-import',async route=>{
    imports.push(route.request().postDataJSON())
    await route.fulfill({json:{text:'Pasted document teaching content.'}})
  })
  await page.getByRole('button',{name:'Edit tomorrow’s plan'}).click()
  await page.getByText('Paste a document or text instead',{exact:true}).click()
  const field=page.getByRole('textbox',{name:'Transcript or sermon notes',exact:true})
  const paste=async(name,type,content)=>field.evaluate((element,{name,type,content})=>{
    const data=new DataTransfer();data.items.add(new File([content],name,{type}));data.setData('text/plain','Do not paste this file label')
    element.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
  },{name,type,content})
  await paste('Teaching.pdf','application/pdf','%PDF fixture')
  await expect(page.locator('.transcript-filename')).toHaveText('Teaching.pdf')
  await expect(field).toHaveValue('Pasted document teaching content.')
  expect(imports).toHaveLength(1)
  expect(imports[0].name).toBe('Teaching.pdf')
  expect(Buffer.from(imports[0].data,'base64').toString()).toBe('%PDF fixture')
  await paste('photo.png','image/png','image fixture')
  await expect(page.getByRole('alert')).toContainText('Use a Word (.docx), PDF, or text transcript file')
  await expect(field).toHaveValue('Pasted document teaching content.')
  await paste('Teaching.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document','docx fixture')
  await expect(page.locator('.transcript-filename')).toHaveText('Teaching.docx')
  expect(imports).toHaveLength(2)
  await expect(page.getByRole('heading',{name:'Active teaching',exact:true})).toBeVisible()
  await expect(page.locator('.sermon-source-card .sermon-generate')).toBeEnabled()
  await field.fill('Manually pasted text')
  await expect(page.locator('.transcript-filename')).toHaveCount(0)
  await expect(field).toHaveValue('Manually pasted text')
})


test('Finance overview keeps Cash Forecast focused and pillar analysis optional',async({page},testInfo)=>{
  let analysisCalls=0
  page.on('request',request=>{if(request.url().includes('/functions/pillar-analysis'))analysisCalls++})
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  const overview=page.locator('.finance-overview')
  await expect(overview.getByRole('heading',{name:'Finance',exact:true})).toBeVisible()
  await expect(overview.getByRole('region',{name:'Financial position'})).toBeVisible()
  await expect(overview.getByRole('button',{name:/Projected month end/})).toContainText('$')
  await expect(page.locator('.pillar-analysis-command')).toHaveCount(0)
  expect(analysisCalls).toBe(0)
  await page.screenshot({path:'test-results/finance-overview-'+testInfo.project.name+'.png',fullPage:true})
  const destinations=overview.getByRole('navigation',{name:'Finance destinations'})
  await destinations.getByRole('button',{name:/^Cash Forecast/}).click()
  await expect(page.getByRole('heading',{name:'Cash Forecast',exact:true})).toBeVisible()
  const details=page.locator('.finance-forecast-details')
  await expect(details).not.toHaveAttribute('open','')
  await expect(page.getByRole('region',{name:'Current and projected cash'})).not.toBeVisible()
  await expect(page.locator('.finance-calendar-intro')).toContainText('freshness unverified')
  await expect(page.locator('.finance-vendor-controls')).toHaveCount(0)
  await details.locator('summary').first().click()
  await expect(page.getByRole('region',{name:'Current and projected cash'})).toBeVisible()
  await details.locator('summary').first().click()
  const width=await page.evaluate(()=>({viewport:window.innerWidth,content:document.documentElement.scrollWidth}))
  expect(width.content).toBeLessThanOrEqual(width.viewport+1)
  await page.screenshot({path:'test-results/finance-clean-'+testInfo.project.name+'.png',fullPage:true})
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Ministry & Fellowship',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await expect(page.getByRole('button',{name:'Insights',exact:true})).toBeVisible()
  await expect(page.locator('.pillar-analysis-command')).toHaveCount(0)
  expect(analysisCalls).toBe(0)
})

test('Bank reconnection preserves saved accounts through cancel, provider failure, and secure success',async({page},testInfo)=>{
  let repaired=false,posts=0,fail=false
  const paid=[]
  page.on('request',request=>{if(/plaid-(accounts|transactions).*([?&])(live|refresh)=1/.test(request.url()))paid.push(request.url())})
  await page.route('**/.netlify/functions/plaid-create-link-token',route=>{
    if(route.request().method()==='POST'){
      posts++;expect(route.request().postDataJSON()).toEqual({itemId:'fixture-existing'})
      return route.fulfill({status:fail?502:200,json:fail?{error:'Secure bank reconnection is temporarily unavailable.'}:{link_token:'fixture-link-token'}})
    }
    return route.fulfill({json:{canReconnect:true,connections:[{item_id:'fixture-existing',institution:'Pinnacle Financial Partners – TN',code:repaired?'':'ITEM_LOGIN_REQUIRED',verified:true}]}})
  })
  await page.route('https://cdn.plaid.com/link/v2/stable/link-initialize.js',route=>route.fulfill({contentType:'application/javascript',body:`window.Plaid={create:options=>({open:()=>{window.fixturePlaid=options;if(!window.fixtureSkipLinkOpen)options.onEvent('OPEN',{})},exit:()=>options.onExit(null),destroy:()=>{}})}` }))
  await page.evaluate(()=>{
    localStorage.setItem('plaid_connections',JSON.stringify([{itemId:'fixture-existing',institution:'Pinnacle Financial Partners – TN',accounts:Array.from({length:13},(_,i)=>({accountId:'fixture-'+i}))}]))
    localStorage.setItem('plaid_synced_at','2026-10-20T11:40:00.000Z')
  })
  const original=await page.evaluate(()=>({roster:localStorage.getItem('plaid_connections'),time:localStorage.getItem('plaid_synced_at')}))
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Dashboard',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  const card=page.getByRole('region',{name:'Bank connection needs attention'})
  await expect(card).toBeVisible()
  await expect(card).toContainText('13 existing accounts')
  await expect(page.locator('.plaid-connect .bank-update-menu > summary')).toBeVisible()
  await card.scrollIntoViewIfNeeded()
  await page.screenshot({path:testInfo.outputPath('bank-reconnect-dashboard.png')})
  const reconnect=card.getByRole('button',{name:'Reconnect securely'})
  await reconnect.click()
  const dialog=page.getByRole('dialog',{name:'Reconnect Pinnacle Financial Partners – TN'})
  await expect(dialog).toBeVisible()
  const box=await dialog.boundingBox(),size=page.viewportSize()
  expect(box.x).toBeGreaterThanOrEqual(0);expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x+box.width).toBeLessThanOrEqual(size.width+1)
  expect(box.y+box.height).toBeLessThanOrEqual(size.height+1)
  await page.screenshot({path:testInfo.outputPath('bank-reconnect-dialog.png')})
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(reconnect).toBeFocused();expect(posts).toBe(0)
  await reconnect.click();fail=true
  await dialog.getByRole('button',{name:'Continue securely',exact:true}).click()
  await expect(dialog.getByRole('alert')).toContainText('temporarily unavailable')
  fail=false
  await dialog.getByRole('button',{name:'Continue securely',exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>!!window.fixturePlaid)).toBe(true)
  await expect(dialog).not.toBeVisible()
  await page.evaluate(()=>window.fixturePlaid.onExit(null))
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('alert')).toContainText('canceled')
  await dialog.getByRole('button',{name:'Continue securely',exact:true}).click()
  await expect(dialog).not.toBeVisible()
  await page.evaluate(()=>window.fixturePlaid.onSuccess('unused-public-token',{}))
  await expect(dialog.getByRole('alert')).toContainText('Plaid still requires you to sign in')
  await dialog.getByRole('button',{name:'Continue securely',exact:true}).click()
  await expect(dialog).not.toBeVisible()
  repaired=true
  await page.evaluate(()=>window.fixturePlaid.onSuccess('unused-public-token',{}))
  await expect(card).toHaveCount(0)
  await expect(dialog.getByRole('status')).toHaveText('Plaid confirms this bank is connected. No sign-in is required right now.')
  await dialog.getByRole('button',{name:'Done',exact:true}).click()

  // An existing bank can be reauthorized before it reports a sign-in issue.
  const priorPosts=posts
  await page.locator('.plaid-connect .bank-update-menu > summary').click()
  await page.getByRole('button',{name:/^Update bank sign-in/}).click()
  const chooser=page.getByRole('dialog',{name:'Update bank sign-in',exact:true})
  await expect(chooser).toBeVisible()
  expect(posts).toBe(priorPosts)
  await chooser.getByRole('button',{name:/^Pinnacle Financial Partners/}).click()
  await expect(dialog).toBeVisible()
  expect(posts).toBe(priorPosts)
  await dialog.getByRole('button',{name:'Continue securely',exact:true}).click()
  await expect.poll(()=>posts).toBe(priorPosts+1)
  await expect(dialog).not.toBeVisible()
  await page.evaluate(()=>window.fixturePlaid.onExit(null))
  await page.evaluate(()=>{window.fixtureSkipLinkOpen=true;window.fixturePlaid=null})
  await dialog.getByRole('button',{name:'Continue securely',exact:true}).click()
  await expect(dialog.getByRole('status')).toHaveText('Opening secure sign-in…')
  await expect.poll(()=>page.evaluate(()=>!!window.fixturePlaid)).toBe(true)
  await page.evaluate(()=>window.fixturePlaid.onSuccess('unused-public-token',{}))
  await expect(dialog.getByRole('status')).toHaveText('Plaid confirms this bank is connected. No sign-in is required right now.')
  await dialog.getByRole('button',{name:'Done',exact:true}).click()
  await expect(chooser).not.toBeVisible()
  await expect(page.locator('.plaid-connect .bank-update-menu > summary')).toBeFocused()
  expect(await page.evaluate(()=>({roster:localStorage.getItem('plaid_connections'),time:localStorage.getItem('plaid_synced_at')}))).toEqual(original)
  expect(paid).toEqual([])
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true)
})


test('Cash Forecast ending balance correction reviews a zero close for the selected account and date',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Cash Forecast',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  const surface=testInfo.project.name==='iphone'?page.locator('.finance-calendar-mobile-agenda'):page.locator('.finance-calendar-month-grid')
  await surface.getByRole('button',{name:`Edit ending balance for ${dateKey()}`,exact:true}).click()
  const dialog=page.getByRole('dialog',{name:`Correct ending balance for ${dateKey()}`})
  await expect(dialog).toBeVisible()
  const editor=dialog.getByRole('region',{name:'Daily ending balance'})
  await editor.getByLabel('Ending balance',{exact:true}).fill('0')
  await editor.getByLabel('Note or statement reference').fill('Statement closing balance')
  const accountId=await editor.getByLabel('Account',{exact:true}).inputValue()
  const request=page.waitForRequest(r=>r.url().includes('action=prepare-direct'))
  await editor.getByRole('button',{name:'Review balance correction'}).click()
  const input=(await request).postDataJSON()
  expect(input.operation.type).toBe('finance.close.set')
  expect(input.operation.targetId).toBe(accountId)
  expect(input.operation.targetDate).toBe(dateKey())
  expect(input.operation.payload.amount).toBe(0)
  expect(Number.isInteger(input.expectedVersion)).toBe(true)
  await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
})

test('Cash Forecast retains dated history without a fresh balance check, including quiet days',async({page},testInfo)=>{
 const records=cashForecastRecords(),ago=n=>{const d=new Date(`${dateKey()}T12:00:00Z`);d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10)}
 records.lslj_finance_v9.plaidBalanceHistory=[{date:ago(3),capturedAt:`${ago(3)}T16:00:00Z`,kind:'intraday',balances:{'plaid-operating':1000}}]
 records.plaid_actuals_cache.value=JSON.stringify([...JSON.parse(records.plaid_actuals_cache.value),{id:'old-posted',date:ago(5),amount:25,accountId:'plaid-operating',name:'Earlier payment',pending:false},{id:'later-posted',date:ago(2),amount:100,accountId:'plaid-operating',name:'Later payment',pending:false}])
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click()
 await openMenuIfMobile(page,testInfo);await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 if(testInfo.project.name==='iphone'){
   await page.getByRole('button',{name:/Show earlier days/}).click()
   await page.locator(`.finance-calendar-mobile-agenda > [data-agenda-date="${ago(1)}"]`).click()
 }else{
   await expect(page.locator(`.cal-cell[data-date="${ago(1)}"]`)).toContainText('$900.00')
   await page.locator(`.cal-cell[data-date="${ago(1)}"]`).press('Enter')
 }
 await page.getByText('Projected balance & movement',{exact:true}).click()
 await expect(page.getByText('Reconstructed end-of-day balance · estimate',{exact:true})).toBeVisible()
 await expect(page.getByRole('region',{name:'Daily ending balance'}).getByRole('button',{name:'Edit ending balance'})).toBeVisible()
 await expect(page.locator('body')).not.toContainText('Something went wrong')
})

test('Cash Forecast manual balance refresh ignores an old local cooldown and remains available for retry',async({page},testInfo)=>{
 await page.evaluate(()=>localStorage.setItem('plaid_balance_retry_at',new Date(Date.now()+6*3600000).toISOString()))
 let attempts=0
 await page.route('**/.netlify/functions/plaid-accounts?live=1',route=>{attempts++;return route.fulfill({status:503,json:{error:'Institution temporarily unavailable'}})})
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 const status=page.locator('.plaid-connect'),refresh=status.getByRole('button',{name:'Request live bank update',exact:true})
 await status.locator('.bank-update-menu > summary').click();await expect(refresh).toBeEnabled();await refresh.click()
 await expect(status.getByRole('alert')).toContainText('Institution temporarily unavailable')
 await status.locator('.bank-update-menu > summary').click();await expect(refresh).toBeEnabled();await refresh.click()
 await expect.poll(()=>attempts).toBe(2)
 await status.locator('.bank-update-menu > summary').click();await expect(refresh).toBeEnabled()
 await status.locator('.bank-update-menu > summary').press('Escape')
 await status.getByRole('button',{name:'Bank information',exact:true}).click()
 await expect(status.getByRole('button',{name:'Reload available bank history'})).toBeVisible()
})

test('Cash Forecast spending accountability opens evidence and stages reviewed decisions',async({page},testInfo)=>{
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.locator('.app-main').getByRole('button',{name:/^Spending Review/}).click()
 await expect(page.getByRole('heading',{name:'Spending Review'})).toBeVisible()
 await expect(page.getByRole('region',{name:'Spending accountability'})).toContainText('Unbudgeted')
 await page.getByRole('button',{name:/Neighborhood Market/}).click()
 const editor=page.getByRole('region',{name:'Review spending exception'})
 await expect(editor).toBeVisible()
 await page.screenshot({path:testInfo.outputPath('spending-review.png')})
 await editor.getByLabel('Explanation or evidence').fill('One-time household purchase reviewed at the daily meeting.')
 const req=page.waitForRequest(r=>r.url().includes('action=prepare-direct'))
 await editor.getByRole('button',{name:'Review my decision',exact:true}).click()
 const payload=(await req).postDataJSON()
 expect(payload.operation.type).toBe('finance.spending.review')
 expect(payload.operation.targetId).toBe('bank-grocery')
 expect(payload.operation.payload.status).toBe('reviewed')
 await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
 await expect.poll(()=>page.locator('.app-main').evaluate(element=>element.scrollWidth-element.clientWidth)).toBeLessThanOrEqual(1)
})


test('sermon activation refreshes an open tomorrow plan and clears stale artifact identity',async({page})=>{
  let version=2
  const oldDate=new Date(`${dateKey()}T12:00:00`);oldDate.setDate(oldDate.getDate()-8)
  const oldKey=oldDate.toISOString().slice(0,10)
  await page.route('**/.netlify/functions/household-data*',route=>{
    const date=new URL(route.request().url()).searchParams.get('date')||dateKey()
    const source={active:true,activeVersion:version,sourceHash:(version===2?'a':'b').repeat(64),sermonDate:version===2?oldKey:dateKey(),title:version===2?'Old sermon':'New reviewed sermon'}
    if(version===2)source.document={id:'old-document',activeVersion:2}
    return route.fulfill({json:{plan:{...plan(),date,spiritual:{...plan().spiritual,sermonSource:source,sermonNotes:{...plan().spiritual.sermonNotes,documentTitle:source.title},devotionFocus:version===2?'Old Day 7':'New Day 1'}}}})
  })
  await page.reload();await openTodayDetails(page)
  await page.getByRole('button',{name:'Edit tomorrow’s plan'}).click()
  await expect(page.locator('.sermon-source-heading')).toContainText('Old sermon')
  await expect(page.getByLabel('Sermon date',{exact:true})).toHaveValue(dateKey())
  version=3
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('brevity-action-completed',{detail:{audit:{affectedRecords:[{resource:'sermon:active',beforeVersion:2,afterVersion:3}]}}})))
  await expect(page.locator('.sermon-source-heading')).toContainText('New reviewed sermon')
  await expect(page.locator('.formation-summary')).toContainText('New Day 1')
  await expect(page.locator('.sermon-document-actions')).not.toContainText('active version 2')
  let requested
  await page.route('**/.netlify/functions/sermon-workflow',route=>{
    requested=route.request().postDataJSON()
    return route.fulfill({json:{document:{id:'new-document',activeVersion:3,files:{}}}})
  })
  await page.getByRole('button',{name:/Create teaching documents only$/}).click()
  await expect.poll(()=>requested?.activeVersion).toBe(3)
  expect(requested.sourceHash).toBe('b'.repeat(64))
})


test('Cash Forecast future closing balance opens a separate reviewed projection override',async({page},testInfo)=>{
 const tomorrow=new Date(`${dateKey()}T12:00:00Z`);tomorrow.setUTCDate(tomorrow.getUTCDate()+1);const date=tomorrow.toISOString().slice(0,10)
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click()
 await openMenuIfMobile(page,testInfo);await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 const surface=testInfo.project.name==='iphone'?page.locator('.finance-calendar-mobile-agenda'):page.locator('.finance-calendar-month-grid')
 if(tomorrow.getUTCMonth()!==Number(dateKey().slice(5,7))-1)await page.getByRole('button',{name:'Next financial calendar month',exact:true}).click()
 await surface.getByRole('button',{name:`Edit ending balance for ${date}`,exact:true}).click()
 const dialog=page.getByRole('dialog',{name:`Correct ending balance for ${date}`})
 await expect(dialog).toContainText('Projected ending balance')
 await dialog.getByLabel('Ending balance',{exact:true}).fill('-25.50')
 const request=page.waitForRequest(r=>r.url().includes('action=prepare-direct'))
 await dialog.getByRole('button',{name:'Review forecast override'}).click()
 const input=(await request).postDataJSON()
 expect(input.operation.type).toBe('finance.forecast-close.set');expect(input.operation.targetDate).toBe(date);expect(input.operation.payload.amount).toBe(-25.5)
 await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
})

test('Cash Forecast grows each week to display every scheduled and bank transaction',async({page},testInfo)=>{
 const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),today=dateKey()
 finance.transactions=Array.from({length:12},(_,i)=>({id:`busy-${i}`,acct:'a1',name:`Scheduled entry ${i+1}`,type:'expense',cat:'Other',freq:'once',start:today,amount:i+1}))
 records.lslj_finance_v9.value=JSON.stringify(finance)
 const actuals=Array.from({length:14},(_,i)=>({id:`posted-${i}`,accountId:'plaid-operating',name:`Posted bank entry ${i+1}`,date:today,amount:i+20,pending:false,category:'Other'}))
 records.plaid_actuals_cache.value=JSON.stringify(actuals)
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
 await page.route('**/.netlify/functions/plaid-transactions*',route=>route.fulfill({json:{connected:true,transactions:actuals,errors:[],syncedAt:new Date().toISOString()}}))
 await page.reload();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click()
 await openMenuIfMobile(page,testInfo);await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 const toggle=page.getByRole('button',{name:/^(Show|Hide) bank activity for/});if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click()
 const cell=testInfo.project.name==='iphone'?page.locator('.finance-calendar-mobile-agenda > [role="button"]').filter({hasText:'Scheduled entry 12'}):page.locator(`.cal-cell[data-date="${today}"]`)
 await expect(cell).toContainText('Scheduled entry 12');await expect(cell).toContainText('Posted bank entry 14')
 if(testInfo.project.name!=='iphone'){
  await expect(cell.locator('.finance-calendar-event')).toHaveCount(26)
  const fits=await cell.evaluate(el=>{const r=el.getBoundingClientRect();return [...el.querySelectorAll('.finance-calendar-event')].every(item=>item.getBoundingClientRect().bottom<=r.bottom)})
  expect(fits).toBe(true)
 }
 await expect(cell).not.toContainText('Est.')
 await cell.screenshot({path:testInfo.outputPath('expanded-calendar-day.png')})
})

test('assigning an unbudgeted charge nets against its budget without opening Ask Brevity',async({page},testInfo)=>{
 const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),prepared=[]
 finance.transactions=[{id:'fuel',acct:'a1',name:'Gas / Fuel fixture',cat:'Transportation',type:'expense',amount:150,freq:'monthly',start:`${dateKey().slice(0,7)}-01`}]
 records.lslj_finance_v9.value=JSON.stringify(finance)
 records.plaid_actuals_cache.value=JSON.stringify([{id:'fuel-charge',accountId:'plaid-operating',name:'Fuel purchase fixture',category:'GENERAL_MERCHANDISE',amount:40,date:dateKey(),pending:false}])
 records.lslj_tx_overrides_v1={key:'lslj_tx_overrides_v1',value:'{}',version:1,updatedAt:new Date().toISOString()}
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
 page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON())})
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=execute',route=>{
  records.lslj_tx_overrides_v1={...records.lslj_tx_overrides_v1,version:2,value:JSON.stringify({'fuel-charge':{id:'fuel-charge',category:'Transportation'}})}
  return route.fulfill({json:{audit:{summary:'Assigned fuel purchase to fuel budget',operations:[],taskLinks:[]}}})
 })
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Spending Review',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:/Fuel purchase fixture/}).click()
 const editor=page.getByRole('region',{name:'Review spending exception'})
 await editor.getByText('Correct this charge',{exact:true}).click()
 await editor.getByRole('button',{name:'Change category',exact:true}).click()
 await editor.getByRole('combobox',{name:'Category',exact:true}).selectOption('Transportation')
 await editor.getByRole('button',{name:'Review category assignment',exact:true}).click()
 const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
 await expect(review).toContainText('Transportation')
 expect(prepared.at(-1).operation).toMatchObject({type:'transaction.categorize',targetId:'fuel-charge',payload:{category:'Transportation'}})
 await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
 await review.getByRole('button',{name:'Apply approved changes',exact:true}).click()
 await expect(review).toHaveCount(0)
 await expect(editor).toContainText('Covered by monthly category allowance')
 await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
 await openMenuIfMobile(page,testInfo);await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Budget',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await expect(page.getByRole('button',{name:/Expenses Actual/})).toContainText('$40.00')
 await expect(page.getByRole('button',{name:/Expenses Budgeted/})).toContainText('$150.00')
 await expect(page.locator('.app-main')).toContainText('$110.00')
})

test('Creating a payer saves and selects it without opening Ask Brevity',async({page},testInfo)=>{
  const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),prepared=[]
  finance.transactions=[{id:'payroll',name:'Genesco payroll fixture',type:'income',amount:721.9,acct:'a1',freq:'weekly',start:dateKey(),end:'',cat:'Income'}]
  records.lslj_finance_v9.value=JSON.stringify(finance);records.plaid_actuals_cache.value='[]'
  let writes=0, payerOptions=[]
  await page.route('**/.netlify/functions/household-state*',route=>{if(route.request().method()!=='GET')writes++;return route.fulfill({json:{records,serverTime:new Date().toISOString()}})})
  await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({json:{version:1,isAdmin:true,vendors:payerOptions,links:{}}}))
  page.on('request',request=>{if(request.url().includes('action=prepare-direct'))prepared.push(request.postDataJSON());if(request.url().includes('action=execute'))writes++})
  await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary', { name: 'Primary navigation' }).getByRole('button', { name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  const agenda=page.locator('.finance-calendar-mobile-agenda')
  if(await agenda.isVisible()){
    const todayRow=agenda.locator(':scope > [role="button"]').filter({hasText:'Today ·'})
    if(await todayRow.getAttribute('aria-expanded')!=='true')await todayRow.click()
  }else{
    const todayCell=page.locator('.cal-cell.is-today')
    if(!(await todayCell.getAttribute('class')||'').includes('is-selected'))await todayCell.locator('.finance-calendar-day-number').click()
  }
  await page.locator('.finance-card').filter({has:page.locator('.finance-calendar-day-header')}).getByText('Genesco payroll fixture',{exact:true}).click()
  const editor=page.locator('.finance-calendar-editor-dialog')
  await expect(editor.getByLabel('Income payer')).toBeVisible()
  await editor.getByRole('combobox',{name:'Income payer',exact:true}).fill('New payer')
  await expect(editor.getByRole('status')).toContainText('No matching saved')
  await expect(editor.getByRole('listbox',{name:'Income payer matches'}).getByRole('option')).toHaveCount(0)
  expect(prepared).toHaveLength(0)
  await editor.getByRole('button',{name:'Create new: New payer',exact:true}).scrollIntoViewIfNeeded()
  await page.screenshot({path:`test-results/payer-search-${testInfo.project.name}.png`})
  await editor.getByRole('button',{name:'Create new: New payer',exact:true}).click()
  await expect(page.locator('.brevity-action-review')).toContainText('Create payer New payer')
  await expect.poll(()=>prepared.length).toBe(1)
  expect(prepared[0].operation).toMatchObject({type:'vendor.create',payload:{name:'New payer',accessMembers:[]}})
  expect(writes).toBe(0)
  await page.route('**/.netlify/functions/brevity-assistant-actions?action=execute',route=>{
    payerOptions=[{id:'new-payer',name:'New payer',accessMembers:[],documents:[]}]
    return route.fulfill({json:{audit:{summary:'Created payer fixture',operations:[],taskLinks:[]}}})
  })
  await page.locator('.brevity-action-review').getByRole('button',{name:'Apply approved changes',exact:true}).click()
  await expect(page.locator('.brevity-action-review')).toHaveCount(0)
  await expect(page.locator('.brevity-assistant-drawer.is-open')).toHaveCount(0)
  await expect(editor.getByPlaceholder('e.g. Mortgage, Paycheck, Car insurance')).toHaveValue('Genesco payroll fixture')
  await expect(editor.getByRole('combobox',{name:'Income payer',exact:true})).toHaveValue('New payer')
  await expect(editor.getByRole('button',{name:'Review move and reconcile'})).toBeDisabled()
  await expect(editor).toContainText('Choose a different bank posting date')
  const datesFit=await editor.locator('input[type="date"]').evaluateAll(inputs=>inputs.every(input=>input.getBoundingClientRect().right<=input.parentElement.getBoundingClientRect().right+1))
  expect(datesFit).toBe(true)
  await editor.getByRole('button',{name:'Review scheduled change'}).click()
  await page.getByRole('button',{name:/This item only/}).click()
  await expect.poll(()=>prepared.length).toBe(2)
  expect(prepared[1].operation.payload.vendorId).toBe('new-payer')
  expect(prepared[1].operation.targetId).toBe('payroll')
  expect(writes).toBe(1)
})

test('Today keeps date navigation compact and moves saved history to Settings',async({page},testInfo)=>{
 await page.route('**/.netlify/functions/household-archive*',route=>route.fulfill({json:{rows:[],cursor:null}}))
 const toolbar=page.locator('.app-toolbar.is-today')
 await expect(toolbar.getByRole('navigation',{name:'Daily plan navigation'})).toBeVisible()
 await expect(toolbar.getByRole('button',{name:'Meeting History',exact:true})).toHaveCount(0)
 await expect(toolbar.getByRole('button',{name:/Sign-off requests/})).toHaveCount(0)
 await expect(toolbar.getByRole('button',{name:'Archive',exact:true})).toHaveCount(0)
 await expect(toolbar).not.toContainText('Meeting recordings & transcripts')
 await toolbar.screenshot({path:testInfo.outputPath('today-compact-toolbar.png')})
 const box=await toolbar.boundingBox()
 expect(box.height).toBeLessThan(['iphone','tablet'].includes(testInfo.project.name)?130:85)
 expect(await toolbar.evaluate(el=>getComputedStyle(el).flexWrap)).toBe('nowrap')
 expect(await page.locator('.app-main').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
 await toolbar.screenshot({path:testInfo.outputPath('today-compact-toolbar.png')})
 await toolbar.getByRole('button',{name:'Next day',exact:true}).click()
 const next=new Date(`${dateKey()}T12:00:00Z`);next.setUTCDate(next.getUTCDate()+1)
 await expect(toolbar.getByLabel('Daily plan date')).toHaveValue(next.toISOString().slice(0,10))
 await toolbar.getByRole('button',{name:'Today',exact:true}).click()
 await expect(toolbar.getByLabel('Daily plan date')).toHaveValue(dateKey())
 await openSavedMeetings(page)
 await expect(page.getByRole('dialog',{name:'Meeting History',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Close Meeting History',exact:true}).click()
 await page.getByRole('button',{name:'Browse archive history',exact:true}).click()
 await expect(page.getByRole('region',{name:'Household archive',exact:true})).toBeVisible()
})

test('Personal calendar grows to keep every week reachable after filtering',async({page},testInfo)=>{
 const month=dateKey().slice(0,7),last=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()
 const events=Array.from({length:18},(_,i)=>({id:`dense-${i}`,title:`Detailed personal appointment ${i+1} with a long calendar description`,source:'icloud',appleCalendarOwner:'Larry',appleCalendarName:'Larry',owner:'Larry',date:`${month}-${String(i<16?2:last).padStart(2,'0')}`,time:'10:00 AM'}))
 await page.route('**/.netlify/functions/icloud-calendar*',route=>route.fulfill({json:{events,connected:true,syncedAt:new Date().toISOString()}}))
 await page.reload();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household Management',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Family Calendar',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('group',{name:'Calendars to show'}).getByRole('button',{name:'Larry',exact:true}).click()
 await page.getByRole('button',{name:'Month',exact:true}).click()
 await expect(page.locator('.family-calendar-day')).toHaveCount(last)
 await expect(page.locator('.family-calendar-grid')).toContainText('Detailed personal appointment 18')
 expect(await page.locator('.family-calendar').evaluate(el=>el.getBoundingClientRect().bottom>=el.querySelector('.family-calendar-grid').getBoundingClientRect().bottom)).toBe(true)
 const finalDay=page.getByRole('button',{name:`Review plan for ${month}-${last}`,exact:true})
 await finalDay.scrollIntoViewIfNeeded()
 const main=await page.locator('.app-main').boundingBox(),day=await finalDay.boundingBox()
 expect(day.y).toBeGreaterThanOrEqual(main.y)
 expect(day.y+day.height).toBeLessThanOrEqual(main.y+main.height)
 await page.screenshot({path:testInfo.outputPath('personal-calendar-final-week.png')})
})

test('Apple event calendar selector reviews a move and refreshes its destination without opening chat',async({page},testInfo)=>{
 const familyId=`apple-${'a'.repeat(64)}`,personalId=`apple-${'b'.repeat(64)}`
 let moved=false,prepared=null,writes=0
 const event={id:'move-fixture',uid:'move-fixture',href:'/family/move.ics',etag:'v1',title:'Calendar move fixture',date:dateKey(),time:'09:00',endTime:'09:30',owner:'Family',appleCalendarOwner:'Family',appleCalendarName:'Family',appleCalendarId:familyId,calendarCanMove:true,source:'icloud'}
 await page.route('**/.netlify/functions/icloud-calendar*',route=>route.fulfill({json:{events:[moved?{...event,id:'personal/move-fixture',href:'/personal/move.ics',etag:'v2',owner:'Larry',sourceReadOnly:true,appleCalendarOwner:'Larry',appleCalendarName:'Personal',appleCalendarId:personalId}:event],destinations:[{id:familyId,name:'Family',owner:'Family'},{id:personalId,name:'Personal',owner:'Larry'}],calendar:'Family, Personal',connected:true}}))
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=history',route=>route.fulfill({json:{member:'Larry',role:'admin',permissions:{Larry:{calendar:true}},history:[]}}))
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=prepare-calendar',route=>{prepared=route.request().postDataJSON();return route.fulfill({json:{proposal:{id:'move-proposal',summary:prepared.summary,operations:[prepared.operation]}}})})
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=execute',route=>{writes++;moved=true;return route.fulfill({json:{audit:{summary:'Moved event to Personal'}}})})
 await page.reload();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household Management',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Family Calendar',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Month',exact:true}).click()
 await page.getByRole('button',{name:'Edit Calendar move fixture',exact:true}).click()
 const dialog=page.getByRole('dialog')
 await dialog.getByRole('combobox',{name:'Calendar',exact:true}).selectOption(personalId)
 await dialog.getByRole('button',{name:'Review calendar move',exact:true}).click()
 await expect(dialog).toContainText('Move from Family to Personal')
 expect(prepared.operation.type).toBe('calendar.move');expect(prepared.operation.payload.calendarId).toBe(personalId);expect(prepared.expectedEventToken).toBe('v1');expect(writes).toBe(0)
 await dialog.getByRole('button',{name:'Apply reviewed change',exact:true}).click()
 await expect(dialog).toHaveCount(0)
 expect(writes).toBe(1)
 await page.getByRole('group',{name:'Calendars to show'}).getByRole('button',{name:'Larry',exact:true}).click()
 await expect(page.locator('.family-calendar-grid')).toContainText('Calendar move fixture')
 await page.getByRole('button',{name:'Edit Calendar move fixture',exact:true}).click()
 await expect(page.getByRole('dialog').getByRole('combobox',{name:'Calendar',exact:true})).toHaveValue(personalId)
 await expect(page.getByRole('dialog').getByLabel('Title',{exact:true})).toHaveCount(0)
 await expect(page.locator('.brevity-assistant-panel')).toHaveCount(0)
})

test('Budget consolidates recurring records and exports matching CSV XLSX and PDF totals',async({page},testInfo)=>{
 const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),month=dateKey().slice(0,7)
 finance.transactions=[{id:'dues-a',acct:'a1',name:'HOA Dues',cat:'Housing',type:'expense',freq:'monthly',start:month+'-01',amount:100},{id:'dues-b',acct:'a1',name:'HOA Dues',cat:'Housing',type:'expense',freq:'once',start:month+'-10',amount:200}]
 records.lslj_finance_v9.value=JSON.stringify(finance)
 records.lslj_budget_v1={key:'lslj_budget_v1',value:'{}',version:1,updatedAt:new Date().toISOString()}
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click()
 await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Budget',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 const row=page.locator('.finance-budget-line').filter({hasText:'HOA Dues'})
 await expect(row).toHaveCount(1);await expect(row.locator('.finance-budget-line-budget')).toHaveText('$300.00')
 const toolbar=page.locator('.finance-export[aria-label="Export Budget '+month+'"]')
 const {readFile}=await import('node:fs/promises')
 for(const format of ['csv','xlsx','pdf']){
  if(await toolbar.locator('details').count() && !(await toolbar.locator('details').getAttribute('open')!==null))await toolbar.locator('summary').click();await toolbar.getByLabel('Export format').selectOption(format)
  const waiting=page.waitForEvent('download');await toolbar.getByRole('button',{name:'Export',exact:true}).click();const download=await waiting
  expect(download.suggestedFilename()).toContain(`${month}.${format}`)
  const bytes=await readFile(await download.path())
  if(format==='csv'){expect(bytes.toString()).toContain('"HOA Dues","Expense","300","0"');expect(bytes.toString().match(/HOA Dues/g)).toHaveLength(1)}
  if(format==='xlsx'){const {default:JSZip}=await import('jszip');const zip=await JSZip.loadAsync(bytes);expect(await zip.file('xl/worksheets/sheet2.xml').async('string')).toContain('<v>300</v>')}
  if(format==='pdf'){const {createRequire}=await import('node:module');const parse=createRequire(import.meta.url)('pdf-parse/lib/pdf-parse.js');const pdf=await parse(new Uint8Array(bytes));expect(pdf.text).toContain('HOA Dues');expect(pdf.text).toContain('300')}
 }
 await page.getByRole('button',{name:'Next budget month'}).click()
 await expect(row.locator('.finance-budget-line-budget')).toHaveText('$100.00')
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true)
})

test('financial workspaces expose working exports without opening Ask Brevity',async({page},testInfo)=>{
 test.setTimeout(90000)
 await mockBackend(page,{financeFixture:true});await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({json:{version:1,isAdmin:true,vendors:[],links:{}}}));await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 for(const screen of ['Overview','Transactions','Cash Forecast','Spending Review','Accounts','Vendors','Debts','Budget','Accounting','Reporting','Scenario Modeling','Meetings']){
  if(screen!=='Overview'){
   await openMenuIfMobile(page,testInfo)
   await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:screen,exact:true}).click();await closeMenuIfMobile(page,testInfo)
  }
  if(screen==='Meetings')await page.locator('.fm-export-menu > summary').click()
  if(screen==='Accounting')await page.getByRole('navigation',{name:'Accounting tabs'}).getByRole('button',{name:'Recurring activity',exact:true}).click();const toolbar=page.locator('.finance-export:visible').first();await expect(toolbar,screen).toBeVisible()
  if(await toolbar.locator('summary').count())await toolbar.locator('summary').click();await toolbar.getByLabel('Export format').selectOption('csv')
  const waiting=page.waitForEvent('download');await toolbar.getByRole('button',{name:'Export',exact:true}).click();const download=await waiting
  expect(download.suggestedFilename()).toMatch(/\.csv$/)
  if(screen==='Reporting')await page.getByText('Detailed statements and annual reports',{exact:true}).click()
  if(screen==='Reporting')for(const name of ['Overview','Profit & Loss','Cash Flow','Balance Sheet','Budget vs Actual','Vendor Spend']){
   await page.getByRole('tab',{name,exact:true}).click()
   const statement=name==='Cash Flow'?page.locator('.finance-export[aria-label^="Export Cash Flow "]:visible'):page.locator('.finance-export[aria-label="Export financial report"]:visible').last();if(!(await statement.locator('details').getAttribute('open')!==null))await statement.locator('summary').click();await statement.getByLabel('Export format').selectOption('csv')
   const next=page.waitForEvent('download');await statement.getByRole('button',{name:'Export',exact:true}).click();expect((await next).suggestedFilename()).toMatch(/\.csv$/)
  }
  if(screen==='Budget'){
   await page.getByRole('button',{name:'Edit monthly targets',exact:true}).click()
   const grid=page.locator('.finance-export:visible').first();await grid.locator('summary').click();await grid.getByLabel('Export format').selectOption('csv')
   const next=page.waitForEvent('download');await grid.getByRole('button',{name:'Export',exact:true}).click();expect((await next).suggestedFilename()).toContain('Budget-Plan')
  }
  await expect(page.getByRole('dialog',{name:'Ask Brevity',exact:true})).toHaveCount(0)
 }
})

test('Today completion retries the exact direct save and Undo without opening Hey Brevity',async({page},testInfo)=>{
 const today=plan(),requests=[];let prepares=0,executes=0,complete=false
 await page.route('**/.netlify/functions/household-data*',route=>route.fulfill({json:{plan:{...today,topPriorities:today.topPriorities.map(x=>x.id==='p2'?{...x,status:complete?'complete':'pending'}:x)}}}))
 page.on('request',r=>{if(new URL(r.url()).pathname==='/.netlify/functions/brevity-assistant')requests.push(r.url())})
 await page.route('**/.netlify/functions/brevity-assistant-actions*',async route=>{
  const action=new URL(route.request().url()).searchParams.get('action'),body=route.request().postDataJSON()
  if(action==='prepare-direct'){prepares++;return route.fulfill({json:{proposal:{id:'quick-proposal',risk:'confirmation',operations:[{...body.operation,id:'quick-operation',domain:'planning'}]}}})}
  if(action==='execute'){executes++;expect(body.proposalId).toBe('quick-proposal');if(executes===1)return route.fulfill({status:503,json:{error:'Temporary connection problem'}});complete=true;return route.fulfill({json:{audit:{id:'quick-audit',summary:'Outcome complete',operations:[{type:'plan.pillar.update',domain:'planning',targetDate:dateKey()}]}}})}
  if(action==='undo'){complete=false;return route.fulfill({json:{audit:{id:'undo-audit',operations:[{type:'plan.pillar.update',domain:'planning',targetDate:dateKey()}]}}})}
  return route.fulfill({json:{history:[],permissions:{Larry:{planning:true}},role:'admin'}})
 })
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Mark complete: Complete today’s essential commitments',exact:true}).first().click()
 const notice=page.locator('.day-save-status');await expect(notice).toContainText('Save not confirmed')
 await expect(page.locator('.brevity-assistant-drawer')).not.toHaveClass(/is-open/)
 await notice.getByRole('button',{name:'Retry save',exact:true}).click();await expect(notice).toContainText('Saved · Complete')
 expect(prepares).toBe(1);expect(executes).toBe(2);expect(requests).toHaveLength(0)
 await notice.getByRole('button',{name:'Undo',exact:true}).click();await expect(notice).toContainText('Undone')
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true)
 await notice.screenshot({path:testInfo.outputPath('direct-task-save.png')})
})

test('Alignment rejects analysis that finishes after its transcript changes',async({page},testInfo)=>{
 await openTodayDetails(page);await page.getByRole('button',{name:'Edit tomorrow’s plan'}).click();await closeMenuIfMobile(page,testInfo)
 const capture=page.getByLabel(/Alignment meeting capture$/)
 await capture.getByRole('button',{name:'Meeting History',exact:true}).click()
 await expect(page.getByRole('dialog',{name:'Meeting History',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Close Meeting History',exact:true}).click()
 await capture.getByLabel(/transcript$/).fill('We agreed to prepare questions.')
 let release;const hold=new Promise(resolve=>release=resolve)
 await page.route('**/.netlify/functions/alignment-meeting-analyze',async route=>{await hold;await route.fulfill({json:{summary:'Old result',changes:{household:{priorities:['Old suggestion']}}}})})
 await capture.getByRole('button',{name:'Analyze with Brevity',exact:true}).click()
 await capture.getByLabel(/transcript$/).fill('Correction: we have not agreed yet.')
 release()
 await expect(capture).toContainText('changed during analysis')
 await expect(capture.getByRole('button',{name:'Apply Suggestions to Draft',exact:true})).toHaveCount(0)
 await expect(page.locator('.brevity-assistant-drawer')).not.toHaveClass(/is-open/)
})

test('Exact Today completion command avoids AI and preserves the saved conversation receipt',async({page},testInfo)=>{
 let modelCalls=0,executions=0
 page.on('request',request=>{if(new URL(request.url()).pathname==='/.netlify/functions/brevity-assistant')modelCalls++})
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=prepare-direct',route=>{const body=route.request().postDataJSON();expect(body.operation.payload.patch.priorities.find(x=>x.id==='p2').status).toBe('complete');return route.fulfill({json:{proposal:{id:'voice-direct',risk:'confirmation',operations:[{...body.operation,id:'op',domain:'planning'}]}}})})
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=execute',route=>{executions++;return route.fulfill({json:{audit:{id:'voice-audit',operations:[{type:'plan.pillar.update',domain:'planning',targetDate:dateKey()}]},conversation:{version:2,messages:[{role:'user',content:'Mark Complete today’s essential commitments complete'},{role:'assistant',content:'Saved: Complete today’s essential commitments is complete.'}]}}})})
 await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Open Brevity Assistant',exact:true}).click()
 await page.locator('.brevity-assistant-composer textarea').fill('Mark Complete today’s essential commitments complete')
 await page.getByRole('button',{name:'Send message',exact:true}).click()
 await expect(page.locator('.brevity-assistant-transcript')).toContainText('Saved: Complete today’s essential commitments is complete.')
 expect(executions).toBe(1);expect(modelCalls).toBe(0)
})

test('Today direct editor reschedules the original outcome and preserves its notes',async({page},testInfo)=>{
 const today=plan(),prepared=[];today.topPriorities[1].notes='Keep the preparation checklist.'
 await page.route('**/.netlify/functions/household-data*',route=>route.fulfill({json:{plan:today}}))
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=prepare-direct',route=>{const body=route.request().postDataJSON();prepared.push(body);return route.fulfill({json:{proposal:{id:'reschedule',risk:'confirmation',operations:[{...body.operation,id:'op'}]}}})})
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=execute',route=>route.fulfill({json:{audit:{id:'rescheduled',operations:[]}}}))
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Update Complete today’s essential commitments',exact:true}).first().click()
 const editor=page.getByRole('region',{name:'Update Complete today’s essential commitments',exact:true})
 await expect(editor).toBeVisible();await expect(editor.getByLabel('Notes',{exact:true})).toHaveValue('Keep the preparation checklist.')
 const tomorrow=new Date(`${dateKey()}T12:00:00Z`);tomorrow.setUTCDate(tomorrow.getUTCDate()+1)
 await editor.getByLabel('Scheduled date',{exact:true}).fill(tomorrow.toISOString().slice(0,10))
 await editor.getByRole('button',{name:'Save changes',exact:true}).click()
 await expect(editor.getByRole('status')).toHaveText('Saved')
 const row=prepared[0].operation.payload.patch.priorities.find(x=>x.id==='p2')
 expect(row.date).toBe(tomorrow.toISOString().slice(0,10));expect(row.notes).toBe('Keep the preparation checklist.');expect(prepared[0].operation.targetDate).toBe(dateKey())
 await expect(page.locator('.brevity-assistant-drawer')).not.toHaveClass(/is-open/)
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true)
 await editor.screenshot({path:testInfo.outputPath('direct-day-editor.png')})
})

test('Family day redesign keeps the calendar connected and evening preparation reviewable',async({page},testInfo)=>{
 await page.route('**/.netlify/functions/icloud-calendar*',route=>route.fulfill({json:{events:[{id:'redesign-school',appleCalendarOwner:'Family',title:'School planning meeting',date:dateKey(),time:'12:30',endTime:'13:30',owner:'Family',source:'icloud',notes:'Bring questions and agree the support needed.'},{id:'redesign-interview',appleCalendarOwner:'Larry',title:'Interview preparation',date:dateKey(),time:'09:00',endTime:'09:30',owner:'Larry',source:'icloud'}],connected:true,syncedAt:new Date().toISOString()}}))
 await page.reload();await closeMenuIfMobile(page,testInfo)
 const overview=page.getByRole('region',{name:'Your day at a glance',exact:true})
 await expect(overview.getByRole('region',{name:'Day schedule',exact:true})).toBeVisible()
 await expect(overview.getByRole('region',{name:'Day schedule',exact:true})).toContainText('12:30 PM')
 await expect(overview.getByRole('region',{name:'Day schedule',exact:true})).toContainText('School planning meeting')
 await expect(overview.getByRole('region',{name:'Family pillar briefing',exact:true})).toBeVisible()
 await expect(overview.getByRole('region',{name:'Today’s Outcomes',exact:true})).toBeVisible()
 await expect(page.locator('.family-detail-library')).not.toHaveAttribute('open','')
 await overview.scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath('family-today-redesign.png'),fullPage:true})
 expect(await page.locator('.app-main').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
 await page.getByRole('button',{name:'Edit tomorrow’s plan',exact:true}).click()
 await expect(page.getByRole('region',{name:'Evening planning flow',exact:true})).toBeVisible()
 await expect(page.getByText('Draft saved on this device',{exact:true})).toBeVisible()
 await expect(page.getByRole('region',{name:'Day schedule',exact:true})).toBeVisible()
 await page.locator('.morning-alignment-header').scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath('family-evening-redesign.png'),fullPage:true})
 expect(await page.locator('.app-main').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
 await page.getByRole('button',{name:'Add / Edit Outcomes',exact:true}).click()
 const editor=page.getByRole('dialog',{name:'Edit Outcomes',exact:true})
 await editor.getByLabel('Why it matters / help needed',{exact:true}).first().fill('Protect preparation time so the family can help.')
 await editor.getByRole('button',{name:'Use in plan draft',exact:true}).click()
 await expect(page.getByRole('region',{name:'Tomorrow’s Outcomes',exact:true})).toContainText('Protect preparation time so the family can help.')
})

test('At a glance matches all Family calendar entries and opens Today Agenda on every visit',async({page},testInfo)=>{
 const today=dateKey(),yesterday=new Date(`${today}T12:00:00Z`);yesterday.setUTCDate(yesterday.getUTCDate()-1)
 const events=Array.from({length:8},(_,i)=>({id:`family-full-${i}`,title:`Family commitment ${i+1}`,source:'icloud',appleCalendarOwner:'Family',owner:'Terica',date:today,time:i===0?'':'09:00',allDay:i===0}))
 events.push({id:'span',title:'Multi-day family visit',source:'icloud',appleCalendarOwner:'Family',owner:'Lorenzo',date:yesterday.toISOString().slice(0,10),endDate:today,allDay:true})
 events.push({id:'private',title:'Larry personal fixture',source:'icloud',appleCalendarOwner:'Larry',owner:'Larry',date:today,time:'10:00'})
 await page.route('**/.netlify/functions/icloud-calendar*',route=>route.fulfill({json:{events,connected:true,syncedAt:new Date().toISOString()}}))
 await page.reload();await closeMenuIfMobile(page,testInfo)
 const glance=page.getByRole('region',{name:'Day schedule',exact:true})
 await expect(glance.locator('li')).toHaveCount(9)
 await expect(glance).toContainText('All day')
 await expect(glance).toContainText('9:00 AM')
 await expect(glance).toContainText('Family commitment 8')
 await expect(glance).toContainText('Multi-day family visit')
 await expect(glance).not.toContainText('Larry personal fixture')
 await glance.getByRole('button',{name:'Open calendar',exact:true}).click()
 await expect(page.getByRole('button',{name:'Agenda',exact:true})).toHaveAttribute('aria-pressed','true')
 await expect(page.getByLabel('Select calendar timeframe')).toHaveValue('today')
 const calendar=page.locator('.family-calendar-mobile-agenda')
 await expect(calendar).toContainText('9 commitments')
 await expect(calendar).toContainText('Family commitment 8')
 await expect(calendar).not.toContainText('Larry personal fixture')
 await page.getByRole('button',{name:'Larry',exact:true}).click()
 await expect(calendar).toContainText('Larry personal fixture')
 await page.getByRole('button',{name:'Month',exact:true}).click()
 await page.getByRole('button',{name:'Back to Today',exact:true}).click()
 await glance.getByRole('button',{name:'Open calendar',exact:true}).click()
 await expect(page.getByRole('button',{name:'Agenda',exact:true})).toHaveAttribute('aria-pressed','true')
 await expect(page.getByLabel('Select calendar timeframe')).toHaveValue('today')
 await expect(calendar).toContainText('9 commitments')
 await page.screenshot({path:testInfo.outputPath('family-today-agenda.png'),fullPage:true})
})

test('Page utilities omit saved history on Spiritual Maturity and other screens',async({page},testInfo)=>{
 for(const name of ['Spiritual Maturity','Physical Fitness','Education']){
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name,exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await expect(page.locator('.app-main')).toHaveAttribute('data-life-pillar',name==='Spiritual Maturity'?'spiritual':name==='Physical Fitness'?'fitness':'education')
  const toolbar=page.locator('.app-toolbar')
  await expect(toolbar.getByRole('button',{name:'Meeting History',exact:true})).toHaveCount(0)
  await expect(toolbar.getByRole('button',{name:'Archive',exact:true})).toHaveCount(0)
  expect((await toolbar.boundingBox()).height).toBeLessThanOrEqual(80)
  expect(await page.locator('.app-main').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  if(name==='Spiritual Maturity')await expect(toolbar.getByRole('button',{name:'Read Spiritual Maturity aloud',exact:true})).toBeVisible()
 }
 await openSettingsSection(page,'Pending approvals')
 const inbox=page.getByRole('region',{name:'Completion notifications'})
 await inbox.getByRole('button',{name:/Sign-off requests/}).click()
 await expect(page.getByRole('heading',{name:'Completion sign-off',exact:true})).toBeVisible()
 await openSavedMeetings(page)
 await expect(page.getByRole('dialog',{name:'Meeting History',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Close Meeting History',exact:true}).click()
})

test('Cash Forecast redesigned meetings audit all cadence layouts exports and commitment review',async({page},testInfo)=>{
 if(testInfo.project.name==='desktop-chromium')await page.setViewportSize({width:1536,height:1400})
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Meetings',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 const packet=page.getByRole('region',{name:'Prepared FIN-001 meeting packet'})
 const {default:JSZip}=await import('jszip');const fs=await import('node:fs/promises')
 for(const [label,heading]of [['Daily','Protect today’s cash.'],['Weekly','Stay ahead of next week.'],['Monthly','Close the month. Set the next.'],['Quarterly','Check direction. Adjust the plan.'],['Annual','Review the year. Agree the future.']]){
  await page.locator('.fm-tabs').getByRole('button',{name:label,exact:true}).click();await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible()
  await expect(packet.locator('.fm-packet-summary > button')).toHaveCount(4)
  await expect(packet.locator('.fm-brief-agenda > div')).toHaveCount(3)
  await expect(packet.locator('.fm-brief-columns')).toBeVisible()
  await expect(packet.locator('#finance-decisions-assignments')).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2)).toBe(false)
  await page.locator('.app-main').evaluate(el=>el.scrollTop=0)
  await page.screenshot({path:testInfo.outputPath(`meeting-${label}.png`)})
  // Also capture the full component for visual inspection beyond the viewport.
  await packet.locator('#finance-decisions-assignments').scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath(`meeting-${label}-commitments.png`)})
  await packet.locator('.fm-export-menu > summary').click();const download=page.waitForEvent('download');await packet.locator('.fm-export-menu').getByRole('button',{name:'Export',exact:true}).click();const d=await download;expect(d.suggestedFilename()).toMatch(/\.xlsx$/)
  const z=await JSZip.loadAsync(await fs.readFile(await d.path()));expect(await z.file('xl/workbook.xml').async('string')).toContain(`name="${label}"`);expect(await z.file('xl/styles.xml').async('string')).toContain('FF243126')
  await packet.locator('.fm-export-menu > summary').click()
 }
 await packet.getByText('+ Add commitment',{exact:true}).click();await packet.getByPlaceholder('What did we decide?').fill('Review utility payment timing');await packet.getByLabel('New commitment owner').selectOption('Larry');await packet.getByLabel('Assignment due date').fill('2026-11-01')
 await packet.locator('.fm-form-grid').getByRole('button',{name:'Review commitment',exact:true}).click();await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toContainText('Review utility payment timing')
})

test('Cash Forecast counts a named payroll contribution once and retains the next paycheck',async({page},testInfo)=>{
 const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value)
 finance.accounts[0].balance=744.01;finance.accounts[0].plaidCurrentBalance=28.53;finance.accounts[0].plaidAvailableBalance=744.01
 finance.transactions=[{id:'payroll-test',name:"NS - United Women's Health Income",type:'income',amount:719.48,acct:'a1',freq:'weekly',start:dateKey()}]
 records.lslj_finance_v9.value=JSON.stringify(finance)
 records.plaid_actuals_cache.value=JSON.stringify([{id:'payroll-bank',accountId:'plaid-operating',name:'Pending: Telephone/OLB Transfer Credit from *111 to *222Nyla payroll',merchant_name:'Online Transfer',amount:-715.48,date:dateKey(),pending:true}])
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.getByText('Projection details & forecast help',{exact:true}).click()
 const summary=page.getByRole('region',{name:'Current and projected cash'})
 await expect(summary).toContainText('$744.01');await expect(summary).not.toContainText('$1,463.49')
 await summary.getByText('What is included in today’s projection?',{exact:true}).click()
 await expect(summary).toContainText('pending — counted once');await expect(summary).toContainText('−$4.00')
 const cell=page.locator(`[data-date="${dateKey()}"]`)
 await expect(cell).toContainText('$744.01')
 await page.screenshot({path:testInfo.outputPath('payroll-once.png')})
})

test('Scenario Modeling edits import a Scenarios workbook with reviewable payoff evidence',async({page},testInfo)=>{
 const {default:JSZip}=await import('jszip'),z=new JSZip()
 const values={A2:'Workbook test case',A3:'Description',A4:'Salary',B4:6000,C4:80000,D4:1,E4:'Unconfirmed',B16:6000,C18:1500,F18:18000,C20:46753,C21:9000,C22:1000,C23:0,C24:10500,A29:46327,B29:'November Cashflow',C29:1500,D29:10500}
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;')
 z.file('xl/workbook.xml','<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Scenarios" r:id="rId1"/></sheets></workbook>')
 z.file('xl/_rels/workbook.xml.rels','<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
 z.file('xl/worksheets/sheet1.xml',`<worksheet><sheetData>${Object.entries(values).map(([r,v])=>typeof v==='string'?`<c r="${r}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`:`<c r="${r}"><v>${v}</v></c>`).join('')}</sheetData></worksheet>`)
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Scenario Modeling',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.locator('.scenario-legacy > summary').click()
 await page.getByText('Import scenarios from Excel',{exact:true}).click()
 await page.getByLabel('Import scenario workbook').setInputFiles({name:'scenario-test.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:await z.generateAsync({type:'nodebuffer'})})
 await expect(page.getByText('1 scenarios ready from scenario-test.xlsx.')).toBeVisible()
 const request=page.waitForRequest(r=>r.url().includes('action=prepare-direct'));await page.getByRole('button',{name:'Review scenario import',exact:true}).click()
 const payload=(await request).postDataJSON(),imported=JSON.parse(payload.operation.payload.scenarioImportJson)
 expect(imported.scenarios[0].planningExpense).toBe(4500);expect(imported.scenarios[0].source.schedule).toHaveLength(1)
 const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'});await expect(review).toContainText('Workbook test case');await expect(review).toContainText('Preserve recovery plans')
 await review.getByRole('button',{name:'Cancel',exact:true}).click();await expect(page.getByRole('tab',{name:/Current/})).toBeVisible()
})

test('Today Household excludes personal calendars from all guidance sections',async({page},testInfo)=>{
 const date=dateKey(),events=[{id:'family-test',title:'Family focus fixture',source:'icloud',appleCalendarId:'family',appleCalendarOwner:'Family',owner:'Terica',date,time:'23:50',endTime:'23:59'}, {id:'personal-test',title:'Terica personal work fixture',source:'icloud',appleCalendarId:'terica',appleCalendarOwner:'Terica',owner:'Family',participants:['Everyone'],date,time:'00:01',endTime:'23:59'}]
 await page.route('**/.netlify/functions/icloud-calendar*',route=>route.fulfill({json:{events,connected:true,syncedAt:new Date().toISOString()}}))
 await page.reload();await closeMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Household',exact:true}).click()
 const overview=page.getByRole('region',{name:'Your day at a glance'})
 await expect(overview).toContainText('Family focus fixture');await expect(overview).not.toContainText('Terica personal work fixture')
 await expect(page.getByRole('region',{name:'Now and next'})).not.toContainText('Terica personal work fixture')
 await expect(page.getByRole('region',{name:'Remaining today'})).not.toContainText('Terica personal work fixture')
})

test('Scenario Modeling edits offer reviewed favorites and an empty favorites filter',async({page},testInfo)=>{
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Scenario Modeling',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.locator('.scenario-legacy > summary').click()
 await expect(page.getByRole('heading',{name:'Cashflow Scenarios',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'★ Favorites (0)',exact:true}).click()
 await expect(page.getByText('No favorite scenarios yet.',{exact:false})).toBeVisible()
 await expect(page.getByRole('tab',{name:/Current/})).toHaveCount(0)
 await page.getByRole('button',{name:'All scenarios (1)',exact:true}).click()
 const request=page.waitForRequest(r=>r.url().includes('action=prepare-direct'))
 await page.getByRole('button',{name:'Add Current to favorites',exact:true}).click()
 const body=(await request).postDataJSON();expect(body.operation.payload).toEqual({favorite:true});expect(body.operation.targetId).toBe('current')
 const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'});await expect(review).toContainText('favorite')
 await review.getByRole('button',{name:'Cancel',exact:true}).click()
 await expect(page.getByRole('button',{name:'Add Current to favorites',exact:true})).toHaveAttribute('aria-pressed','false')
 await page.screenshot({path:testInfo.outputPath('cashflow-scenarios.png')})
})

test('Scenario Modeling edits retain saved favorites after reload and filter the cards',async({page},testInfo)=>{
 const records=scenarioRecords(),model=JSON.parse(records.brevity_finance_scenarios_v1.value)
 model.scenarios[0].favorite=true
 model.scenarios.push({...model.scenarios[0],id:'alternative',title:'Alternative case',favorite:false})
 records.brevity_finance_scenarios_v1.value=JSON.stringify(model)
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
 await page.reload();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Scenario Modeling',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.locator('.scenario-legacy > summary').click()
 await page.getByRole('button',{name:'★ Favorites (1)',exact:true}).click()
 await expect(page.getByRole('tab')).toHaveCount(1)
 await expect(page.getByRole('button',{name:'Remove Current from favorites',exact:true})).toHaveAttribute('aria-pressed','true')
 await page.locator('.app-main').evaluate(el=>{el.scrollTop=0})
 await page.screenshot({path:testInfo.outputPath('favorites-saved.png')})
 await page.getByRole('button',{name:'All scenarios (2)',exact:true}).click()
 await expect(page.getByRole('tab')).toHaveCount(2)
})

test('Cash Forecast mixes planned and bank entries in descending amount order',async({page},testInfo)=>{
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Cash Forecast',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:/Show bank activity for/}).click()
 const cell=page.locator(`.cal-cell[data-date="${dateKey()}"]`)
 await expect.poll(()=>cell.locator('.finance-calendar-amount').count()).toBeGreaterThan(2)
 const amounts=await cell.locator('.finance-calendar-amount').allTextContents()
 const numbers=amounts.map(x=>Math.abs(Number(x.replace(/[^0-9.]/g,''))))
 expect(numbers.length).toBeGreaterThan(2)
 expect(numbers).toEqual([...numbers].sort((a,b)=>b-a))
})

test('category budget separates forecast capacity from spending and offers category creation',async({page},testInfo)=>{
 const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value),month=dateKey().slice(0,7)
 finance.transactions=[{id:'dining',acct:'a1',name:'Dinner fixture',cat:'Dining Out',type:'expense',amount:100,freq:'once',start:`${month}-20`}]
 records.lslj_finance_v9.value=JSON.stringify(finance)
 records.plaid_actuals_cache.value='[]'
 records.lslj_budget_v1={key:'lslj_budget_v1',value:JSON.stringify({categoryLimits:{[`a1|${month}|dining out`]:{accountId:'a1',category:'Dining Out',month,amount:500,forecastAllocation:0,originalAmount:500}}}),version:1,updatedAt:new Date().toISOString()}
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
 await page.reload();await expect(page.locator('.app-shell')).toBeVisible()
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Budget',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 const summary=page.getByRole('region',{name:'Category budget allocation'})
 const row=summary.locator('article').filter({hasText:'Dining Out'})
 await expect(row).toContainText('Remaining to allocate $400.00')
 await expect(row).toContainText('Remaining to spend Unavailable')
 await expect(row).toContainText('Spent Unavailable')
 await expect(page.getByRole('status',{name:'Budget actuals unavailable'})).toBeVisible()
 await summary.getByRole('button',{name:'Add category',exact:true}).click()
 const form=summary.getByRole('form',{name:'Category budget settings'})
 await expect(form.getByLabel('Budget treatment')).toHaveValue('non-budgeted')
 await form.getByLabel('Category name').fill('Hobbies')
 await form.getByLabel('Budget treatment').selectOption('budgeted')
 await expect(form.getByLabel('Category budget ($)',{exact:true})).toBeVisible()
 await expect(form.getByLabel('Total allocation to Cash Forecast ($)',{exact:true})).toBeVisible()
})

test('transaction metadata supports reviewed notes tags goals and household treatment on every viewport',async({page},testInfo)=>{
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo)
  await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Transactions',exact:true}).click()
  await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Posted only',exact:true}).click()
  await page.getByText('Neighborhood Market',{exact:true}).click()
  await page.getByLabel('Transaction notes').fill('Statement checked\nKeep supporting evidence.')
  await page.getByLabel('Transaction tags').fill('Household, Reviewed')
  await page.getByLabel('Transaction goal').fill('Cash reserve')
  await expect(page.getByLabel('Transaction notes')).toHaveValue('Statement checked\nKeep supporting evidence.')
  await expect(page.getByLabel('Transaction goal')).toHaveValue('Cash reserve')
  await page.getByRole('button',{name:'Review Changes',exact:true}).click()
  await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toBeVisible()
  await expect(page.locator('body')).not.toContainText('Something went wrong')
})

test('Scenario Modeling edits recalculate imported payoff results without saving drafts',async({page},testInfo)=>{
 const records=scenarioRecords(),model=JSON.parse(records.brevity_finance_scenarios_v1.value)
 model.scenarios[0].planningExpense=7964
 model.scenarios[0].source={block:'I',notes:['Minimum cash reserve: $100.00','Annual income tax: $200.00','Annual property tax: $300.00','Loan: $1200.00; monthly cashflow released after payoff: $50.00'],summary:{endingCash:999999},schedule:[['2026-10-01','Savings',100,999,''],['2027-12-01','December cashflow',999,999,'']]}
 records.brevity_finance_scenarios_v1.value=JSON.stringify(model)
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
 await page.reload();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Scenario Modeling',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.locator('.scenario-legacy > summary').click()
 const schedule=page.getByRole('region',{name:'Calculated payoff schedule'})
 const ending=schedule.locator('.scenario-metric').filter({hasText:'Ending modeled cash'})
 const before=await ending.innerText()
 await page.getByLabel('LS Genesco Inc. monthly net draft').fill('8464')
 await expect(ending).not.toHaveText(before)
 await expect(schedule).not.toContainText('$999,999')
 await expect(page.getByLabel('LS Genesco Inc. calculated income share')).toHaveText('100.00%')
 await page.getByLabel('Monthly recurring expense total draft').fill('7864')
 await expect(page.locator('.scenario-summary').first()).toContainText('$600.00')
 await page.screenshot({path:testInfo.outputPath('calculated-scenario-preview.png'),fullPage:false})
 await page.reload();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click();await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Scenario Modeling',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.locator('.scenario-legacy > summary').click()
 await expect(page.getByLabel('LS Genesco Inc. monthly net draft')).toHaveValue('8164')
 await expect(page.getByLabel('Monthly recurring expense total draft')).toHaveValue('7964')
})


test('Scenario Studio shows net income on all tabs, edits tax criteria and floor in both themes',async({page},testInfo)=>{
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Finance',exact:true}).click()
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Scenario Modeling',exact:true}).click()
 await closeMenuIfMobile(page,testInfo)
 const studio=page.getByRole('region',{name:'Scenario Studio',exact:true})
 await studio.getByRole('heading',{name:'Scenario Modeling',exact:true}).waitFor({state:'attached'})
 await expect(studio.getByRole('heading',{name:'Scenario Modeling',exact:true})).toBeVisible()
 await studio.getByLabel('Minimum available cash',{exact:true}).fill('15000')
 await studio.getByRole('button',{name:'LJ QTS $210K',exact:true}).click()
 await studio.getByRole('button',{name:'QTS Data Centers',exact:true}).click()
 await expect(studio.getByLabel('Annual gross salary',{exact:true})).toHaveValue('210000')
 await expect(studio.getByLabel('Filing status',{exact:true})).toHaveValue('single')
 await studio.getByLabel('Annual pre-tax deductions',{exact:true}).fill('10000')
 for(const theme of ['light','dark']){
  await page.evaluate(theme=>document.documentElement.setAttribute('data-theme',theme),theme)
  for(const name of ['Overview','Income','Expenses','Liabilities','Forecast','Compare']){
   await studio.getByRole('navigation',{name:'Scenario Studio tabs'}).getByRole('button',{name,exact:true}).click()
   await expect(studio.locator('.studio-summary').first()).toContainText('Monthly net income')
   expect(await studio.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2)
  }
  await studio.getByRole('navigation',{name:'Scenario Studio tabs'}).getByRole('button',{name:'Overview',exact:true}).click()
  await studio.getByLabel('Minimum available cash',{exact:true}).fill('15000')
  await expect(studio.getByLabel('Minimum available cash',{exact:true})).toHaveValue('15000')
  await page.locator('.app-main').evaluate(el=>{el.scrollTop=0})
  await page.screenshot({path:testInfo.outputPath('scenario-studio-'+theme+'.png')})
 }
 const request=page.waitForRequest(r=>r.url().includes('action=prepare-direct'))
 await studio.getByRole('button',{name:'Save scenario',exact:true}).click()
 const payload=(await request).postDataJSON(),saved=JSON.parse(payload.operation.payload.studioJson)
 expect(saved.assumptions.cashFloor).toBe(15000)
 expect(saved.assumptions.incomes.find(r=>r.name==='QTS Data Centers').pretax).toBe(10000)
 await expect(page.getByRole('dialog',{name:'Review proposed Brevity changes'})).toContainText('15000')
})


test('Scenario Studio known monthly take-home updates net income without changing annual gross',async({page},testInfo)=>{
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Finance',exact:true}).click()
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Scenario Modeling',exact:true}).click()
 await closeMenuIfMobile(page,testInfo)
 const studio=page.getByRole('region',{name:'Scenario Studio',exact:true})
 const planningStart=studio.getByLabel('Planning starts',{exact:true})
 await planningStart.fill((await planningStart.inputValue()).slice(0,7)+'-01')
 await studio.getByRole('button',{name:'LJ QTS $210K',exact:true}).click()
 await studio.getByRole('button',{name:'QTS Data Centers',exact:true}).click()
 await studio.getByLabel('Input method',{exact:true}).selectOption('net')
 await expect(studio.getByLabel('Annual gross salary',{exact:true})).toBeHidden()
 await studio.getByRole('button',{name:'Actual',exact:true}).click()
 const monthView=studio.getByLabel('Monthly view',{exact:true}),nextMonth=new Date((await monthView.inputValue())+'-01T12:00:00Z')
 nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1)
 await monthView.fill(nextMonth.toISOString().slice(0,7))
 const total=studio.locator('.studio-summary').first().locator('strong').first()
 const before=Number((await total.innerText()).replace(/[^0-9.-]/g,''))
 await studio.getByLabel('Known monthly net pay',{exact:true}).fill('12089.20')
 await expect(total).toHaveText(new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(before+12089.2))
 const incomeRow=studio.getByRole('row').filter({hasText:'QTS Data Centers'})
 await expect(incomeRow).toContainText('$12,089.20')
 await expect(incomeRow).toContainText('$210,000.00')
 await studio.getByText('Annual gross for tax estimates (optional)',{exact:true}).click()
 await expect(studio.getByLabel('Annual gross salary',{exact:true})).toHaveValue('210000')
 const request=page.waitForRequest(r=>r.url().includes('action=prepare-direct'))
 await studio.getByRole('button',{name:'Save scenario',exact:true}).click()
 const saved=JSON.parse((await request).postDataJSON().operation.payload.studioJson)
 const income=saved.assumptions.incomes.find(r=>r.name==='QTS Data Centers')
 expect(income.monthlyNet).toBe(12089.2)
 expect(income.annualGross).toBe(210000)
})

test('Scenario Studio reserve payoff ledger reconciles and remains readable in both themes',async({page},testInfo)=>{
 const {createStudio}=await import('../src/finance/scenarioStudioModel.js')
 const a=createStudio({title:'Reserve audit',incomes:[{id:'job',description:'LJ job',monthlyNet:8000}]},5000,[],'2026-01-01')
 a.months=12;a.openingCash=24000;a.liabilities=[{id:'card',name:'LJ Discover',balance:5000,payment:1000,apr:0,dueDay:1,include:true,method:'Principal only'}]
 a.expenses.push({id:'tax',name:'Annual property tax',taxKind:'property-tax',amount:12000,frequency:'annual',start:'2026-10-01',end:'',enabled:true})
 const state={...JSON.parse(scenarioRecords().brevity_finance_scenarios_v1.value),studioPlans:[{id:'studio-audit',assumptions:a,baseline:a}]}
 await page.route('**/.netlify/functions/household-state*',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({records:{brevity_finance_scenarios_v1:{key:'brevity_finance_scenarios_v1',value:JSON.stringify(state),version:10,updatedAt:new Date().toISOString()}},serverTime:new Date().toISOString()})}))
 await page.evaluate(state=>localStorage.setItem('brevity_finance_scenarios_v1',JSON.stringify(state)),state)
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Finance',exact:true}).click()
 await openMenuIfMobile(page,testInfo)
 await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Scenario Modeling',exact:true}).click()
 await closeMenuIfMobile(page,testInfo)
 const studio=page.getByRole('region',{name:'Scenario Studio',exact:true})
 await studio.getByLabel('Select scenario',{exact:true}).selectOption('studio-audit')
 await expect(studio.getByLabel('Minimum available cash',{exact:true})).toHaveValue('24000')
 await studio.getByRole('navigation',{name:'Scenario Studio tabs'}).getByRole('button',{name:'Forecast',exact:true}).click()
 await expect(studio.getByRole('columnheader',{name:'Description',exact:true})).toBeVisible()
 await expect(studio.locator('.studio-ledger').getByRole('row').filter({hasText:'LJ Discover payoff'})).toContainText('-$5,000.00')
 await expect(studio.locator('.studio-ledger').getByRole('row').filter({hasText:'2026 property tax payoff'})).toContainText('-$12,000.00')
 await expect(studio.getByRole('columnheader',{name:'Year',exact:true})).toBeVisible()
 for(const theme of ['light','dark']){
  await page.evaluate(theme=>document.documentElement.setAttribute('data-theme',theme),theme)
  await studio.getByLabel('Forecast detail').scrollIntoViewIfNeeded()
  expect(await studio.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2)
  await page.screenshot({path:testInfo.outputPath('payoff-ledger-'+theme+'.png')})
 }
 await studio.getByLabel('Forecast detail').selectOption('monthly')
 const march=studio.getByRole('row').filter({hasText:'2026-03'})
 await expect(march).toContainText('$3,000.00')
 await studio.getByLabel('Minimum available cash',{exact:true}).fill('30000')
 await expect(studio.getByRole('row').filter({hasText:'2026-03'})).toContainText('$3,000.00')
 await expect(studio.getByRole('row').filter({hasText:'2026-03'})).toContainText('$5,000.00')
})

test('categorization rules support five criteria and choosing or creating a vendor',async({page},testInfo)=>{
 const vendors=[{id:'market',name:'Market Vendor',accessMembers:[],documents:[]}];let prepared,executions=0
 await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({json:{version:1,isAdmin:true,vendors,links:{}}}))
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=prepare-direct',route=>{
  const body=route.request().postDataJSON();prepared=body.operation
  return route.fulfill({json:{proposal:{id:'rule-test',summary:body.summary,risk:'strong-confirmation',operations:[{...body.operation,id:'op',domain:'finance',risk:'strong-confirmation',allowedScopes:['this-item'],defaultScope:'this-item'}]}}})
 })
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=execute',route=>{
  executions++;if(prepared.type==='vendor.create')vendors.push({id:'new-vendor',name:prepared.payload.name,accessMembers:[],documents:[]})
  return route.fulfill({json:{audit:{id:'rule-test',summary:'Saved',taskLinks:[]}}})
 })
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click()
 await openMenuIfMobile(page,testInfo);await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Transactions',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Posted only',exact:true}).click();await page.getByRole('button',{name:'Manage rules',exact:true}).click()
 const dialog=page.getByRole('dialog',{name:'Categorization rules'}),add=dialog.getByRole('button',{name:'+ Add criterion',exact:true})
 await expect(dialog.getByRole('group')).toHaveCount(1)
 await dialog.getByLabel('Match text').fill('Market');await dialog.getByLabel('Apply category').fill('Groceries')
 await add.click()
 const second=dialog.getByRole('group',{name:'Criterion 2',exact:true})
 await second.getByLabel('Match using').selectOption('amount');await second.getByLabel('Match method').selectOption('greater');await second.getByLabel('Amount',{exact:true}).fill('20')
 await expect(dialog).toContainText('1 posted sample found.')
 await second.getByLabel('Amount',{exact:true}).fill('30');await expect(dialog).toContainText('0 posted samples found.')
 await second.getByLabel('Amount',{exact:true}).fill('20')
 await add.click();await add.click();await add.click();await expect(add).toBeDisabled()
 await dialog.getByRole('button',{name:'Remove criterion 5'}).click();await expect(add).toBeEnabled()
 await dialog.getByRole('button',{name:'Remove criterion 4'}).click();await dialog.getByRole('button',{name:'Remove criterion 3'}).click()
 await second.getByLabel('Connector 2').selectOption('or');await expect(dialog.getByLabel('Rule logic')).toContainText(' OR ')
 await second.getByLabel('Connector 2').selectOption('and');await expect(dialog.getByLabel('Rule logic')).toContainText(' AND ')
 const picker=dialog.getByRole('combobox',{name:'Rule vendor or payer'})
 await picker.fill('Market');await dialog.getByRole('option',{name:'Market Vendor',exact:true}).click();await expect(picker).toHaveValue('Market Vendor')
 await picker.fill('New Grocery Vendor');await dialog.getByRole('button',{name:'Create new: New Grocery Vendor'}).click()
 const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
 await expect(review).toBeVisible();expect(prepared.type).toBe('vendor.create')
 await review.getByRole('button',{name:'Apply approved changes'}).click();await expect(review).not.toBeVisible()
 await expect(picker).toHaveValue('New Grocery Vendor');await expect(second.getByLabel('Amount',{exact:true})).toHaveValue('20')
 await dialog.getByRole('checkbox',{name:/Apply this rule to all past/}).check()
 await expect(dialog).toHaveJSProperty('scrollWidth',await dialog.evaluate(el=>el.clientWidth))
 await page.evaluate(()=>document.fonts.ready)
 for(const theme of ['dark','light']){
  await page.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme)
  await dialog.evaluate(el=>el.scrollTop=0)
  await page.screenshot({path:testInfo.outputPath(`rule-criteria-${theme}.png`),fullPage:true})
  await picker.scrollIntoViewIfNeeded()
  await page.screenshot({path:testInfo.outputPath(`rule-vendor-${theme}.png`),fullPage:true})
 }
 await dialog.getByRole('button',{name:'Review new rule'}).click();await expect(review).toBeVisible()
 expect(prepared.payload.criteria).toEqual([{field:'originalStatement',operator:'contains',value:'Market',join:'and'},{field:'amount',operator:'greater',value:20,join:'and'}])
 expect(prepared.payload.vendorId).toBe('new-vendor');expect(prepared.payload.applyToExisting).toBe(true)
 await expect(review).toContainText('New Grocery Vendor')
 await review.getByRole('button',{name:'Cancel',exact:true}).click();expect(executions).toBe(1)
})

test('categorization rules edit in place with deletion only inside the editor',async({page},testInfo)=>{
 test.setTimeout(60000)
 let saved=[{id:'saved-rule',name:'Market rule',createdDate:'2026-10-01',applyToExisting:true,conditions:{originalStatement:{on:true,match:'contains',value:'Market'},accounts:{on:true,value:'a1'}},actions:{updateCategory:{on:true,value:'Groceries'},assignVendor:{on:true,value:'vendor-1'}}}],prepared,executions=0
 const records=cashForecastRecords()
 await page.route('**/.netlify/functions/household-state**',route=>route.fulfill({json:{records:{...records,lslj_tx_rules_v1:{key:'lslj_tx_rules_v1',value:JSON.stringify(saved),version:executions+1,updatedAt:new Date().toISOString()}},serverTime:new Date().toISOString()}}))
 await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({json:{version:1,isAdmin:true,vendors:[{id:'vendor-1',name:'Market Vendor',accessMembers:[],documents:[]}],links:{}}}))
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=prepare-direct',route=>{
  const body=route.request().postDataJSON();prepared=body.operation
  return route.fulfill({json:{proposal:{id:'edit-rule-proposal',summary:body.summary,risk:'strong-confirmation',operations:[{...prepared,id:'op',domain:'finance',risk:'strong-confirmation',allowedScopes:['this-item'],defaultScope:'this-item'}]}}})
 })
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=execute',route=>{
  executions++
  if(prepared.type==='transaction.rule.update'){const p=prepared.payload;saved=saved.map(r=>r.id===prepared.targetId?{...r,name:p.title,criteria:p.criteria,createdDate:p.createdDate,applyToExisting:p.applyToExisting,conditions:{accounts:{on:!!p.accountId,value:p.accountId}},actions:{updateCategory:{on:true,value:p.category},assignVendor:{on:!!p.vendorId,value:p.vendorId}}}:r)}
  if(prepared.type==='transaction.rule.delete')saved=saved.filter(r=>r.id!==prepared.targetId)
  return route.fulfill({json:{audit:{id:'edited',summary:'Saved',taskLinks:[]}}})
 })
 async function openRules(){
  await page.goto('/?view=today');await expect(page.locator('.app-shell')).toBeVisible()
  await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click()
  await openMenuIfMobile(page,testInfo);await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Transactions',exact:true}).click();await closeMenuIfMobile(page,testInfo)
  await page.getByRole('button',{name:'Posted only',exact:true}).click();await page.getByRole('button',{name:'Manage rules',exact:true}).click()
 }
 await openRules()
 let dialog=page.getByRole('dialog',{name:'Categorization rules'})
 await expect(dialog.getByRole('button',{name:'Delete rule',exact:true})).toHaveCount(0)
 await expect(dialog.getByRole('button',{name:'Review removal'})).toHaveCount(0)
 await dialog.getByRole('button',{name:'Edit rule',exact:true}).click()
 const editor=page.getByRole('dialog',{name:'Edit rule',exact:true})
 await expect(editor.getByLabel('Rule name')).toHaveValue('Market rule');await expect(editor.getByLabel('Match text')).toHaveValue('Market')
 await expect(editor.getByLabel('Rule start date')).toHaveValue('2026-10-01')
 await expect(editor.getByLabel('Apply category')).toHaveValue('Groceries');await expect(editor.getByRole('combobox',{name:'Rule vendor or payer'})).toHaveValue('Market Vendor')
 await editor.getByLabel('Match text').fill('Discard me');await editor.getByRole('button',{name:'Back to rules'}).click();expect(executions).toBe(0)
 await dialog.getByRole('button',{name:'Edit rule',exact:true}).click();await expect(editor.getByLabel('Match text')).toHaveValue('Market')
 await editor.getByLabel('Rule name').fill('Weekly groceries');await editor.getByLabel('Apply category').fill('Household groceries')
 await editor.getByRole('button',{name:'+ Add criterion',exact:true}).click()
 const amount=editor.getByRole('group',{name:'Criterion 2'});await amount.getByLabel('Match using').selectOption('amount');await amount.getByLabel('Amount',{exact:true}).fill('25')
 for(const theme of ['dark','light']){await page.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);await editor.getByRole('button',{name:'Delete rule',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath(`edit-rule-${theme}.png`),fullPage:true})}
 await editor.getByRole('button',{name:'Review rule changes'}).click()
 const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'})
 await expect(review).toBeVisible();expect(prepared.type).toBe('transaction.rule.update');expect(prepared.targetId).toBe('saved-rule');expect(prepared.payload.criteria).toHaveLength(2);expect(prepared.payload.vendorId).toBe('vendor-1');expect(executions).toBe(0)
 await review.getByRole('button',{name:'Apply approved changes'}).click();await expect(review).not.toBeVisible();expect(saved).toHaveLength(1)
 await openRules();await dialog.getByRole('button',{name:'Edit rule',exact:true}).click()
 await expect(editor.getByLabel('Rule name')).toHaveValue('Weekly groceries');await expect(editor.getByRole('group')).toHaveCount(2)
 await editor.getByRole('button',{name:'Delete rule',exact:true}).click();await expect(review).toBeVisible();expect(prepared.type).toBe('transaction.rule.delete');expect(prepared.targetId).toBe('saved-rule')
 await review.getByRole('button',{name:'Cancel',exact:true}).click();expect(executions).toBe(1);expect(saved).toHaveLength(1)
})

test('categorization rules continuously propose categories and vendors with bulk review and uncategorized queue',async({page},testInfo)=>{
 const records=cashForecastRecords(),finance=JSON.parse(records.lslj_finance_v9.value)
 finance.transactions=[{...finance.transactions[0],name:'Neighborhood Market',cat:'Groceries',vendorId:'vendor-1'}]
 records.lslj_finance_v9.value=JSON.stringify(finance)
 records.lslj_tx_rules_v1={key:'lslj_tx_rules_v1',value:'[]',version:1,updatedAt:new Date().toISOString()}
 let prepared,executions=0
 await page.route('**/.netlify/functions/household-state**',route=>route.fulfill({json:{records,serverTime:new Date().toISOString()}}))
 await page.route('**/.netlify/functions/finance-vendors**',route=>route.fulfill({json:{version:1,isAdmin:true,vendors:[{id:'vendor-1',name:'Neighborhood Market',accessMembers:[],documents:[]}],links:{}}}))
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=prepare-direct',route=>{
  const body=route.request().postDataJSON();prepared=body.operations
  return route.fulfill({json:{proposal:{id:'suggestion-review',summary:body.summary,risk:'strong-confirmation',operations:prepared.map((op,i)=>({...op,id:`op-${i}`,domain:'finance',risk:'strong-confirmation',allowedScopes:['this-item'],defaultScope:'this-item'}))}}})
 })
 await page.route('**/.netlify/functions/brevity-assistant-actions?action=execute',route=>{executions++;return route.fulfill({json:{audit:{id:'approved',summary:'Saved',taskLinks:[]}}})})
 await page.goto('/?view=today');await expect(page.locator('.app-shell')).toBeVisible()
 await openMenuIfMobile(page,testInfo);await page.getByRole('button',{name:'Finance',exact:true}).click()
 await openMenuIfMobile(page,testInfo);await page.getByRole('complementary',{name:'Primary navigation'}).getByRole('button',{name:'Transactions',exact:true}).click();await closeMenuIfMobile(page,testInfo)
 await page.getByRole('button',{name:'Posted only',exact:true}).click()
 await page.getByText('Review suggested categories and vendors',{exact:true}).click()
 const queue=page.getByRole('region',{name:'Suggested categorization changes'})
 await expect(queue).toContainText('Create rule: Neighborhood Market categorization')
 await queue.locator('article > details > summary').filter({hasText:'Neighborhood Market categorization'}).click()
 await expect(queue.getByRole('combobox',{name:'Vendor for Neighborhood Market categorization'})).toHaveValue('Neighborhood Market')
 await expect(queue).toContainText('Vendor assignment is optional.')
 await queue.getByRole('button',{name:'Dismiss all',exact:true}).click();await expect(queue.getByRole('button',{name:'Review selected',exact:true})).toBeDisabled();expect(executions).toBe(0)
 await queue.getByRole('button',{name:'Restore denied suggestions'}).click()
 await queue.locator('summary').filter({hasText:/Uncategorized/}).click();await expect(queue).toContainText('Uncategorized · Needs review')
 for(const theme of ['dark','light']){await page.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);await queue.scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath(`rule-suggestions-${theme}.png`),fullPage:true})}
 await queue.getByRole('checkbox',{name:'Select all suggestions',exact:true}).check()
 await queue.getByRole('button',{name:'Review selected',exact:true}).click()
 const review=page.getByRole('dialog',{name:'Review proposed Brevity changes'});await expect(review).toBeVisible()
 expect(prepared).toHaveLength(1);expect(prepared[0].payload).toMatchObject({category:'Groceries',vendorId:'vendor-1',applyToExisting:true});expect(executions).toBe(0)
 await review.getByRole('button',{name:'Cancel',exact:true}).click();expect(executions).toBe(0)
})
