import test from 'node:test'
import assert from 'node:assert/strict'
import {createStudio,studioIncomeView,projectStudio,validateStudio} from './scenarioStudioModel.js'

test('full monthly income includes future jobs and Actual follows first and subsequent paychecks',()=>{
 const plan=createStudio({incomes:[{id:'ls',description:'LS Mativ',start:'2026-12-20',monthlyNet:5200}]},400,[],'2026-12-01')
 plan.months=1
 Object.assign(plan.incomes[0],{firstPayDate:'2027-01-08',firstPayNet:1000,frequency:'biweekly'})
 assert.equal(studioIncomeView(plan).income,5200)
 assert.equal(studioIncomeView(plan,'2026-12').income,0)
 assert.equal(projectStudio(plan).months[0].income,0)
 assert.equal(studioIncomeView(plan,'2027-01').income,3400)
 assert.equal(studioIncomeView(plan,'2027-01').cashFlow,3000)
 assert.equal(studioIncomeView(plan,'2027-04').income,7200)
 plan.incomes[0].enabled=false
 assert.equal(studioIncomeView(plan).income,0)
 assert.equal(studioIncomeView(plan,'2027-01').income,0)
})

test('legacy effective date, last day of month, dated bonuses and first paycheck validation',()=>{
 const plan=createStudio({incomes:[{id:'legacy',start:'2027-01-31',monthlyNet:1000}]},0,[],'2027-01-01')
 plan.bonuses=[{id:'b',name:'Bonus',date:'2027-02-12',amount:375,enabled:true}]
 assert.equal(studioIncomeView(plan).income,1000)
 assert.equal(studioIncomeView(plan,'2027-02').income,1375)
 plan.incomes[0].firstPayDate='2027-01-10'
 assert.throws(()=>validateStudio(plan),/First paycheck/)
})
