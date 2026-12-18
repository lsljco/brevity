import {bothDirectionsCriteria} from '../../src/finance/ruleCriteria.js'
import {deleteScenario} from '../../src/finance/scenarioDeletion.js'
import {saveCategory} from '../../src/finance/categoryCatalog.js'
import {validateStudio} from '../../src/finance/scenarioStudioModel.js'
import {validateScenarioImport} from '../../src/finance/scenarioWorkbookImport.js'
import {buildUniquePlaidAccountMap} from '../../src/finance/calendarSemantics.js'
import {isTransferTransaction} from '../../src/finance/reportingData.js'
import { validateRecovery } from '../../src/finance/recoveryScenario.js'
import {applyPacketEdit} from '../../src/finance/meetingPacketIntelligence.js'
import {submitProjectCompletion,reviewProjectCompletion} from '../../src/homehq/projectSignoff.js'
import {LEARNING_HUB_RESOURCE,applyLearningItem} from '../../src/education/learningHub.js'
import dailyOutcomes from './daily-outcomes.cjs'
import {CARE_RESOURCE,applyCareAction} from '../../src/health/healthCare.js'
import {GOVERNANCE_TYPES,preferenceResource,applyGovernance} from '../../src/governance/governanceModel.js'
import {validateGovernance} from './governance-service.mjs'
import {loadOrchestration} from './household-orchestration.mjs'
import {GOVERNANCE_RESOURCE,applyOrchestration} from '../../src/governance/orchestration.js'
import {validateOrchestrationCase,phaseOneEnabled} from './household-orchestration.mjs'
import {mealReadyForPlanning} from '../../src/meals/mealCategories.js'
import {MEAL_SCHEDULE_RESOURCE,normalizeMealScheduleCommand,scheduleCommandDates,applyMealScheduleCommand,refreshAutomaticDay,generateSafeMealRange,effectiveMealDay} from '../../src/meals/householdMealPlanning.js'
import { APPLE_SOURCES_RESOURCE, normalizeAppleSources } from '../../src/family/appleCalendarSources.js'
import { getHouseholdDateKey } from '../../src/finance/financeTime.js'
import { buildAutoReconciliationReport } from '../../src/finance/autoReconciliation.js'
import { manualReconciliationRow } from '../../src/finance/manualReconciliation.js'
import {setScenarioFavorite} from '../../src/finance/scenarioFavorites.js'
import { mealIdsForDay } from '../../src/meals/mealPlanData.js'
import {projectCalendarEvent} from '../../src/homehq/projectData.js'
import {productionVendorVault,vendorVisible} from './vendor-vault.mjs'
import {VENDOR_RESOURCE,applyVendorOperation} from '../../src/finance/vendorModel.js'
import {productionVendorRepository} from './vendor-store.mjs'
import {applyModulePatch,MODULE_RESOURCE} from '../../src/modules/configuration.js'
import {applyActivity} from './member-activity.mjs'
import {applyLearningObservation,LEARNING_RESOURCE} from './learning-observation.mjs'
import {applyMemberPreference} from './member-preferences.mjs'
import {IMPROVEMENT_RESOURCE,applyImprovement} from './improvement-workflow.mjs'
import {RECIPE_RESOURCE,resolvedRecipes,applyRecipeUpdate,applyRecipeCreate} from './recipe-library-actions.mjs'
import { randomUUID } from 'node:crypto'
import { getStore } from './scoped-store.mjs'
import { deleteRecurringOccurrence, editRecurringOccurrence } from '../../src/finance/recurrenceEditing.js'
import { assignedBudgetLine, buildBudgetLines, applyBudgetTarget } from '../../src/finance/budgetBreakdown.js'
import { calculateDebtPayment } from '../../src/finance/debtModel.js'
import { createEmptyDailyPlan } from '../../src/household/dailyPlan.js'
import { applyHouseholdRecordOperation, householdRecordForOperation, householdResourceKeyForAction } from '../../src/household/householdActionModel.js'
import { createRollingMealDay, validateMealSubstitution, resolveMealDay, addMealDays } from '../../src/meals/mealPlanData.js'
import { permissionForOperation, selectedOperation } from './assistant-action-contract.mjs'

const HOUSEHOLD_ID = process.env.BREVITY_HOUSEHOLD_ID || 'lslj-family'
const SHARED_STORE = 'brevity-household-state'
const PLAN_STORE = 'brevity-household'
const MEAL_STORE = 'brevity-meals'
const SHARED_KEYS = {
  projects:'homehq_items_v1', calendar:'family_calendar_events_v1', overrides:'lslj_tx_overrides_v1',
  rules:'lslj_tx_rules_v1', budget:'lslj_budget_v1', forecasts:'brevity_finance_scenarios_v1', finance:'lslj_finance_v9',
  meetings:'brevity_finance_meetings_v1',
  debts:'brevity_finance_debts_v1',
}
const clone = value => value == null ? value : JSON.parse(JSON.stringify(value))
const nowIso = now => now().toISOString()
const hashValue = (value = '') => {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

export function resourceForOperation(operation) {
  if(operation.type.startsWith('education.hub.'))return LEARNING_HUB_RESOURCE
  if(operation.type.startsWith('health.care.'))return CARE_RESOURCE
  if(operation.type==='orchestration.preferences.update')return preferenceResource(operation.targetId)
  if(operation.type.startsWith('orchestration.'))return GOVERNANCE_RESOURCE
  if(operation.type.startsWith('vendor.'))return VENDOR_RESOURCE
  if(operation.type==='apple.sources.update')return APPLE_SOURCES_RESOURCE
  if(operation.type==='module.configuration.update')return MODULE_RESOURCE
  if(operation.type.startsWith('activity.'))return `activity:${operation.targetId}:${operation.targetDate}`
  if(operation.type==='education.observation.record')return LEARNING_RESOURCE
  if(operation.type==='member.preference.set')return `member-context:${operation.targetId}`
  if(operation.type.startsWith('improvement.'))return IMPROVEMENT_RESOURCE
  if(operation.type==='meal.schedule.update')return MEAL_SCHEDULE_RESOURCE
  if(operation.type.startsWith('meal.recipe.'))return RECIPE_RESOURCE
  if (operation.type === 'nutrition.meal.update' || operation.type === 'nutrition.meal.remove') return `nutrition:${operation.targetId}:${operation.targetDate}`
  if (operation.type === 'nutrition.targets.update') return `nutrition-targets:${operation.targetId}`
  if (operation.type === 'nutrition.meal.log') return `nutrition:${operation.targetId}:${operation.targetDate}`
  if (operation.type === 'meal.substitute') return `meal:${operation.targetDate}`
  if (operation.type === 'sermon.activate') return 'sermon:active'
  const householdKey=householdResourceKeyForAction(operation.type)
  if (householdKey) return `shared:${householdKey}`
  if (operation.type.startsWith('meeting.')) return `shared:${SHARED_KEYS.meetings}`
  if (operation.domain === 'planning') return `plan:${operation.targetDate}`
  if (operation.domain === 'projects') return `shared:${SHARED_KEYS.projects}`
  if (operation.type.startsWith('calendar.')) return 'calendar:apple-family'
  if(operation.type==='finance.category.save')return `shared:${SHARED_KEYS.finance}`
  if(operation.type==='transaction.bulk.update')return `shared:${SHARED_KEYS.overrides}`
  if (operation.type === 'transaction.allocate' || operation.type === 'transaction.categorize' || operation.type === 'transaction.update') return `shared:${SHARED_KEYS.overrides}`
  if (['transaction.rule.create','transaction.rule.update','transaction.rule.delete','transaction.rule.reorder'].includes(operation.type)) return `shared:${SHARED_KEYS.rules}`
  if (operation.type === 'budget.update') return `shared:${SHARED_KEYS.budget}`
  if (operation.type === 'forecast.update') return `shared:${SHARED_KEYS.forecasts}`
  if (operation.type === 'finance.account.link' || (operation.type.startsWith('finance.close.') || operation.type.startsWith('finance.forecast-close.') || ['finance.spending.review','finance.statement.import','finance.reserve.set'].includes(operation.type))) return `shared:${SHARED_KEYS.finance}`
  if (operation.type.startsWith('recurring.')) return `shared:${SHARED_KEYS.finance}`
  if (operation.type.startsWith('debt.')) return `shared:${SHARED_KEYS.debts}`
  throw new Error(`No action resource exists for ${operation.type}.`)
}

export function recordForOperation(value, operation) {
  if(operation.type.startsWith('education.hub.'))return value?.items?.find(item=>item.id===operation.targetId)||null
  if(operation.type.startsWith('health.care.'))return value?.items?.find(item=>item.id===operation.targetId)||null
  if(operation.type.startsWith('orchestration.'))return value?.cases?.[operation.targetId]||null
  if(operation.type.startsWith('vendor.'))return value?.vendors?.find(v=>v.id===(operation.payload?.vendorId||operation.targetId))||null
  if(operation.type.startsWith('activity.'))return (value?.entries||[]).find(item=>item.id===operation.payload?.entryId)||null
  if(operation.type==='improvement.transition')return (Array.isArray(value)?value:[]).find(item=>item.id===operation.targetId)
  if(operation.type==='meal.recipe.update')return resolvedRecipes(value).find(meal=>meal.id===operation.targetId)||null
  if (operation.type === 'nutrition.meal.update' || operation.type === 'nutrition.meal.remove') return (value?.entries||[]).find(entry=>entry.id===operation.payload?.entryId)||null
  if (operation.type.startsWith('household.')) return householdRecordForOperation(value,operation)
  if (operation.type === 'sermon.activate') return value || null
  if (operation.type === 'decision.update') return (value?.decisions || []).find(item => item.id === operation.targetId)
  if (operation.type === 'assignment.update') return (value?.assignments || []).find(item => item.id === operation.targetId)
  if (operation.type === 'plan.overview.update') return value || null
  if (operation.type === 'plan.pillar.update') return value?.[operation.payload?.pillar] || null
  if (operation.type === 'plan.alignment.update') return value?.morningAlignment || null
  if (operation.type === 'plan.recap.update') return value?.recap || null
  if (operation.type === 'project.review' || operation.type === 'project.update' || operation.type === 'project.delete') return (Array.isArray(value) ? value : []).find(item => item.id === operation.targetId)
  if (operation.type === 'forecast.update') return ['model','planningExpense','expenseMode'].includes(operation.targetId) ? value : (value?.scenarios || []).find(item => item.id === operation.targetId)
  if (operation.type === 'finance.account.link') return (value?.accounts || []).find(item => item.id === operation.targetId)
  if (operation.type.startsWith('recurring.') && operation.type !== 'recurring.create') return (value?.transactions || []).find(item => item.id === operation.targetId)
  if (operation.type.startsWith('debt.') && operation.type !== 'debt.create') return (Array.isArray(value) ? value : []).find(item => item.id === operation.targetId)
  if (operation.type === 'meeting.action.update') return (value?.openActions || []).find(item => item.id === operation.targetId)
  if (operation.type === 'meeting.correction.update') return (value?.corrections || []).find(item => item.id === operation.targetId)
  if (operation.type === 'meeting.history.update') return (value?.meetings || []).find(item => item.id === operation.targetId)
  if (['transaction.rule.update','transaction.rule.delete'].includes(operation.type)) return (Array.isArray(value) ? value : []).find(item => item.id === operation.targetId)
  return null
}

function mergeAllowed(record, payload) { return { ...record, ...clone(payload), updatedAt:new Date().toISOString() } }

export function applyRecordOperation(value, operation, createId = randomUUID, context = {}) {
  const before = clone(value)
  if(operation.type==='meeting.packet.edit')return {before,after:applyPacketEdit(value||{},JSON.parse(operation.payload.commandJson),{actor:context.actor,at:nowIso(context.now||(()=>new Date()))})}
  if(operation.type.startsWith('health.care.'))return {before,after:applyCareAction(value,operation,{actor:context.actor,now:context.now||(()=>new Date()),createId})}
  if(GOVERNANCE_TYPES.includes(operation.type))return {before,after:applyGovernance(value,operation,{actor:context.actor,now:context.now||(()=>new Date()),createId,governanceContext:context.governanceContext})}
  if(operation.type.startsWith('orchestration.'))return {before,after:applyOrchestration(value,operation,{actor:context.actor,now:context.now||(()=>new Date()),createId,orchestrationCase:context.orchestrationCase})}
  if(operation.type.startsWith('vendor.')){
    if(operation.type==='vendor.create'&&operation.targetId&&value?.vendors?.some(v=>v.id===operation.targetId))throw Error('Vendor identity already exists. Refresh the suggestions.')
    return {before,after:applyVendorOperation(value,operation,operation.type==='vendor.create'&&operation.targetId?()=>operation.targetId:createId)}
  }
  if(operation.type==='apple.sources.update')return {before,after:normalizeAppleSources(operation.payload).sources}
  if(operation.type.startsWith('education.hub.'))return {before,after:applyLearningItem(value,operation)}
  if(operation.type==='module.configuration.update')return {before,after:applyModulePatch(value,operation.payload)}
  if(operation.type.startsWith('activity.'))return {before,after:applyActivity(value,operation,{actor:context.actor,now:context.now||(()=>new Date()),createId})}
  if(operation.type==='education.observation.record')return {before,after:applyLearningObservation(value,operation,{actor:context.actor,now:context.now||(()=>new Date()),createId})}
  if(operation.type==='member.preference.set')return {before,after:applyMemberPreference(value,operation)}
  if(operation.type.startsWith('improvement.'))return {before,after:applyImprovement(value,operation,{actor:context.actor,now:context.now||(()=>new Date()),createId})}
  if(operation.type==='finance.category.save')return {before,after:saveCategory(value,operation)}
  if(operation.type==='transaction.bulk.update'){const after=clone(value||{});for(const [index,id] of operation.payload.transactionIds.entries()){const accepted=operation.payload.acceptedCategories?.[index];after[id]={...(after[id]||{}),id,...(accepted?{category:accepted,_acceptedCategory:accepted}:{}),...(operation.payload.category?{category:operation.payload.category,budgetLineId:null,...(after[id]?._acceptedCategory?{_acceptedCategory:null}:{})}:{}),...(operation.payload.vendorId?{_reviewedVendorId:operation.payload.vendorId}:{})}}return {before,after}}
  const payload = operation.payload || {}
  if(operation.type==='nutrition.meal.update' || operation.type==='nutrition.meal.remove'){
    const entries=value?.entries||[],index=entries.findIndex(entry=>entry.id===payload.entryId&&entry.member===operation.targetId&&entry.date===operation.targetDate)
    if(index<0)throw new Error('That saved meal is no longer available. Refresh and review the latest record.')
    const afterEntries=clone(entries)
    if(operation.type==='nutrition.meal.remove')afterEntries.splice(index,1)
    else {
      const estimate=payload.estimateJson?JSON.parse(payload.estimateJson):null
      afterEntries[index]={...afterEntries[index],name:payload.name,macros:Object.fromEntries(['calories','proteinGrams','carbohydrateGrams','fatGrams'].map(key=>[key,payload[key]])),...(estimate?{ingredients:clone(estimate.ingredients),nutrients:clone(estimate.perServingNutrients||null),warnings:clone(estimate.warnings||[])}:{}),nutritionBasis:estimate?.nutritionBasis||`Member corrected: ${payload.reason}`,correctedAt:nowIso(context.now||(()=>new Date())),correctedBy:context.actor||operation.targetId,correctionReason:payload.reason}
    }
    return{before,after:{...value,entries:afterEntries}}
  }
  if(operation.type==='nutrition.targets.update')return{before,after:{...(value||{}),member:operation.targetId,...clone(payload)}}
  if(operation.type==='nutrition.meal.log'){
    const estimate=JSON.parse(payload.estimateJson)
    const item={id:createId(),name:payload.name,member:operation.targetId,date:operation.targetDate,ingredients:clone(estimate.ingredients),macros:clone(estimate.perServingMacros),nutrients:clone(estimate.perServingNutrients||null),warnings:clone(estimate.warnings||[]),nutritionBasis:estimate.nutritionBasis||'',loggedAt:nowIso(context.now||(()=>new Date())),loggedBy:context.actor||operation.targetId}
    return{before,after:{...(value||{}),member:operation.targetId,date:operation.targetDate,entries:[...(value?.entries||[]),item]},createdId:item.id}
  }
  if (operation.type.startsWith('household.')) return applyHouseholdRecordOperation(value,operation,{...context,createId})
  if (operation.type === 'sermon.activate') {
    let candidate
    try { candidate=JSON.parse(payload.candidateJson) } catch { throw new Error('The reviewed sermon candidate is unreadable.') }
    const currentVersion=Number(context.recordVersion??value?.version??0)
    if (operation.targetId !== 'active-sermon' || candidate?.id !== payload.draftId || candidate?.sourceHash !== payload.sourceHash || Number(candidate?.baseActiveVersion) !== currentVersion) {
      throw Object.assign(new Error('The active sermon changed after this candidate was created. Refresh and review the current source before activating another sermon.'),{code:'VERSION_CONFLICT'})
    }
    if (!candidate?.sermonNotes || !candidate?.formation || candidate?.source?.sourceHash !== payload.sourceHash) throw new Error('The retained sermon candidate is incomplete or does not match its source fingerprint.')
    const activatedAt=nowIso(context.now||(()=>new Date()))
    const after={
      id:`active-sermon-${payload.sourceHash.slice(0,16)}`,
      draftId:payload.draftId,
      sourceHash:payload.sourceHash,
      source:{...clone(candidate.source),sourceHash:payload.sourceHash},
      sermonNotes:clone(candidate.sermonNotes),
      formation:clone(candidate.formation),
      model:String(candidate.model||''),
      activatedAt,
      activatedBy:context.actor||'Household member',
    }
    return {before,after}
  }
  if (operation.type === 'plan.overview.update') {
    const after = { ...(value || {}), ...clone(payload.patch) }
    if (Object.hasOwn(payload.patch, 'topPriorities')) { after.household = { ...(after.household || {}), priorities:clone(payload.patch.topPriorities) }; after.outcomesReviewed = true; delete after.outcomesInheritedFrom }
    if (payload.origin === 'generated-draft') after.generatedBy = 'brevity-daily-household-plan'
    if (JSON.stringify(after) === JSON.stringify(value)) throw new Error('The daily-plan overview already has the reviewed values. Refresh before preparing another change.')
    return { before, after }
  }
  if (operation.type === 'plan.pillar.update') {
    const pillar = payload.pillar
    const current = value?.[pillar] || {}
    const patch = clone(payload.patch)
    if(pillar==='household'&&Object.hasOwn(patch,'keyFocus')&&patch.keyFocus!==current.keyFocus){patch.keyFocusCompleted=false;patch.keyFocusDate=''}
    const nextPillar = pillar === 'education' && patch.isaiah
      ? { ...current, ...patch, isaiah:{ ...(current.isaiah || {}), ...patch.isaiah } }
      : { ...current, ...patch }
    const after = { ...(value || {}), [pillar]:nextPillar }
    if (pillar === 'household' && Object.hasOwn(patch, 'priorities')) { after.topPriorities = clone(patch.priorities); after.outcomesReviewed = true; delete after.outcomesInheritedFrom }
    if (payload.origin === 'generated-draft') after.generatedBy = 'brevity-daily-household-plan'
    if (JSON.stringify(after) === JSON.stringify(value)) throw new Error(`The ${pillar} daily plan already has the reviewed values. Refresh before preparing another change.`)
    return { before, after }
  }
  if (operation.type === 'plan.alignment.update') {
    const after = { ...(value || {}), morningAlignment:{ ...(value?.morningAlignment || {}), ...clone(payload.patch) } }
    if (JSON.stringify(after) === JSON.stringify(value)) throw new Error('Morning Alignment already has the reviewed values. Refresh before preparing another change.')
    return { before, after }
  }
  if (operation.type === 'plan.recap.update') {
    const after = { ...(value || {}), recap:{ ...(value?.recap || {}), ...clone(payload.patch) } }
    if (JSON.stringify(after) === JSON.stringify(value)) throw new Error('The daily recap already has the reviewed values. Refresh before preparing another change.')
    return { before, after }
  }
  if(['meeting.action.update','meeting.correction.update','meeting.history.update'].includes(operation.type)){
    const collection=operation.type==='meeting.action.update'?'openActions':operation.type==='meeting.correction.update'?'corrections':'meetings'
    let found=false
    const afterItems=(value?.[collection]||[]).map(item=>{
      if(item.id!==operation.targetId)return item
      found=true
      return{...item,...clone(payload),updatedAt:nowIso(context.now||(()=>new Date())),updatedBy:context.actor||'Household member'}
    })
    if(!found)throw new Error('That Finance Meeting record no longer exists. Refresh Brevity and review the current meeting data.')
    return{before,after:{...value,[collection]:afterItems}}
  }
  if(operation.type==='meeting.action.create'){
    const createdAt=nowIso(context.now||(()=>new Date()))
    const item={id:createId(),text:payload.text,owner:payload.owner||'',due:payload.due||'',meetingDate:payload.meetingDate||createdAt.slice(0,10),financialEffect:payload.financialEffect||'',...(payload.transactionId?{transactionId:payload.transactionId}:{}),status:'open',createdAt,cadence:payload.cadence||'weekly',createdBy:context.actor||'Household member'}
    return{before,after:{...(value&&!Array.isArray(value)?value:{}),openActions:[item,...(value?.openActions||[])]},createdId:item.id}
  }
  if(operation.type==='meeting.correction.create'){
    const createdAt=nowIso(context.now||(()=>new Date()))
    const item={id:createId(),label:payload.label,value:payload.value,source:payload.source||'User Confirmed',scope:payload.scope||'this occurrence',reason:payload.reason||'',origin:payload.origin||'manually entered',meetingDate:payload.meetingDate||createdAt.slice(0,10),status:'proposed',createdAt,cadence:payload.cadence||'weekly',createdBy:context.actor||'Household member'}
    return{before,after:{...(value&&!Array.isArray(value)?value:{}),corrections:[item,...(value?.corrections||[])]},createdId:item.id}
  }
  if(operation.type==='meeting.session.create'){
    const changedAt=nowIso(context.now||(()=>new Date())),meetingDate=payload.meetingDate||payload.endedAt.slice(0,10)
    const actions=(payload.actions||[]).map(item=>({id:createId(),text:item.text,owner:item.owner||'',due:item.due||'',meetingDate,financialEffect:item.financialEffect||'',status:'open',createdAt:changedAt,cadence:payload.cadence,createdBy:context.actor||'Household member'}))
    const corrections=(payload.corrections||[]).map(item=>({id:createId(),label:item.label,value:item.value,source:item.source||'Proposed',scope:item.scope||'this occurrence',reason:item.reason||'',origin:item.origin||'meeting transcript analysis',meetingDate,status:'proposed',createdAt:changedAt,cadence:payload.cadence,createdBy:context.actor||'Household member'}))
    const meeting={id:createId(),cadence:payload.cadence,startedAt:payload.startedAt,endedAt:payload.endedAt,summary:payload.summary||'',notes:payload.notes||'',transcript:payload.transcript||'',...(payload.packetText?{packetText:payload.packetText}:{}),createdAt:changedAt,createdBy:context.actor||'Household member'}
    const current=value&&!Array.isArray(value)?value:{}
    return{before,after:{...current,openActions:[...actions,...(current.openActions||[])],corrections:[...corrections,...(current.corrections||[])],meetings:[meeting,...(current.meetings||[])]},createdId:meeting.id}
  }
  if(operation.type==='meeting.workspace.update'){
    const current=value&&!Array.isArray(value)?value:{}
    if(operation.targetId==='snapshot')return{before,after:{...current,snapshot:{...(current.snapshot||{}),...clone(payload)}}}
    const notes={...(current.cadenceNotes||{})},cadenceNotes={...(notes[payload.cadence]||{}),[payload.noteIndex]:payload.note}
    return{before,after:{...current,cadenceNotes:{...notes,[payload.cadence]:cadenceNotes}}}
  }
  if(operation.type==='meal.recipe.create')return {before,...applyRecipeCreate(value,operation,{actor:context.actor,now:context.now||(()=>new Date()),createId})}
  if(operation.type==='meal.recipe.update')return {before,after:applyRecipeUpdate(value,operation,{actor:context.actor,now:context.now||(()=>new Date())})}
  if(operation.type==='meal.schedule.update')return {before,after:applyMealScheduleCommand(value,JSON.parse(payload.commandJson),operation.mealContext?.days||{})}
  if(operation.type==='meal.substitute'){
    const errors=validateMealSubstitution({date:operation.targetDate,mealType:payload.mealType,mealId:payload.mealId})
    if(errors.length)throw new Error(errors.join(' '))
    if(!value?.meals||value.date!==operation.targetDate)throw new Error('That meal-plan day is not available. Refresh Brevity and try again.')
    const changedAt=nowIso(context.now||(()=>new Date())),previousMealId=mealIdsForDay(value)[payload.mealType]
    return{before,after:{...value,meals:{...value.meals,[payload.mealType]:payload.mealId},substitutions:{...(value.substitutions||{}),[payload.mealType]:{previousMealId,mealId:payload.mealId,changedAt,changedBy:context.actor||'Household member',actionId:operation.id}}}}
  }
  if (operation.type === 'decision.create') {
    const item = { id:createId(), title:payload.title || operation.description, notes:payload.notes || '', owner:payload.owner || 'Family', participants:payload.participants || [], status:payload.status || 'needs-decision', due:payload.date || operation.targetDate || '', createdAt:new Date().toISOString() }
    return { before, after:{ ...value, decisions:[...(value?.decisions || []), item] }, createdId:item.id }
  }
  if (operation.type === 'decision.update') {
    let found = false
    const next = { ...value, decisions:(value?.decisions || []).map(item => { if (item.id !== operation.targetId) return item; found = true; return mergeAllowed(item, payload) }) }
    if (!found) throw new Error('That decision no longer exists. Refresh Brevity and ask again.')
    return { before, after:next }
  }
  if (operation.type === 'assignment.create') {
    const item = { id:createId(), title:payload.title || operation.description, notes:payload.notes || '', owner:payload.owner || 'Family', participants:payload.participants || [], status:payload.status || 'pending', date:operation.targetDate || payload.date || '', priority:payload.priority || 'normal', ...(payload.startTime?{startTime:payload.startTime}:{}), ...(payload.endTime?{endTime:payload.endTime}:{}), ...(payload.pillar?{pillar:payload.pillar}:{}), ...(payload.source?{source:payload.source}:{}), calendarSync:false, createdAt:new Date().toISOString() }
    return { before, after:{ ...value, assignments:[...(value?.assignments || []), item] }, createdId:item.id }
  }
  if (operation.type === 'assignment.update') {
    let found = false
    const next = { ...value, assignments:(value?.assignments || []).map(item => { if (item.id !== operation.targetId) return item; found = true; return mergeAllowed(item, payload) }) }
    if (!found) throw new Error('That assignment no longer exists. Refresh Brevity and ask again.')
    return { before, after:next }
  }
  if (operation.type === 'project.create') {
    const changedAt=nowIso(context.now||(()=>new Date()))
    const projectFields={...clone(payload)}
    delete projectFields.date;delete projectFields.endDate;delete projectFields.owner
    const item = {
      id:createId(),type:'Renovation',room:'Kitchen',roomCustom:'',title:payload.title || operation.description,
      notes:'',status:'To Do',priority:'Medium',startDate:payload.date || operation.targetDate || '',
      due:payload.endDate || payload.date || operation.targetDate || '',estcost:'',actcost:'',
      raci:payload.raci || { responsible:payload.owner ? [payload.owner] : [], accountable:[], consulted:[], informed:[] },
      pushToFamilyCalendar:false,cname:'',cphone:'',cemail:'',caddress:'',bizLicense:false,coi:false,workersComp:false,
      photos:[],files:[],...projectFields,autoImageEnabled:true,createdBy:context.actor||'Household member',createdAt:changedAt,updatedAt:changedAt,updatedBy:context.actor||'Household member',
    }
    if(item.pushToFamilyCalendar && !projectCalendarEvent(item))throw new Error('A calendar-visible project requires a valid start or due date and an end on or after its start.')
    return { before, after:[...(Array.isArray(value) ? value : []), submitProjectCompletion(item,{actor:context.actor,now:changedAt})], createdId:item.id }
  }
  if (operation.type === 'project.update') {
    let found = false
    const projectChanges = { ...payload }
    if (payload.date !== undefined) { projectChanges.startDate = payload.date; delete projectChanges.date }
    if (payload.endDate !== undefined) { projectChanges.due = payload.endDate; delete projectChanges.endDate }
    const changedAt=nowIso(context.now||(()=>new Date()))
    const after = (Array.isArray(value) ? value : []).map(item => { if (item.id !== operation.targetId) return item; found = true; const updated={...item,...clone(projectChanges),updatedAt:changedAt,updatedBy:context.actor||'Household member',signoffRequired:true,signoffBy:'Larry'};return updated.status==='Done'?submitProjectCompletion(updated,{actor:context.actor,now:changedAt}):payload.status!==undefined?{...updated,completionReview:null}:updated })
    if (!found) throw new Error('That project no longer exists. Refresh Brevity and ask again.')
    const updated=after.find(item=>item.id===operation.targetId)
    if(updated.pushToFamilyCalendar && !projectCalendarEvent(updated))throw new Error('A calendar-visible project requires a valid start or due date and an end on or after its start.')
    return { before, after }
  }
  if(operation.type==='project.review'){const projects=Array.isArray(value)?value:[];if(!projects.some(item=>item.id===operation.targetId))throw Error('That project no longer exists.');return {before,after:projects.map(item=>item.id===operation.targetId?reviewProjectCompletion(item,payload,{actor:context.actor,now:nowIso(context.now||(()=>new Date()))}):item)}}
  if (operation.type === 'project.delete') {
    const projects=Array.isArray(value) ? value : []
    if (!projects.some(item => item.id === operation.targetId)) throw new Error('That project no longer exists. Refresh Brevity and ask again.')
    return { before, after:projects.filter(item => item.id !== operation.targetId) }
  }
  if (operation.type === 'transaction.allocate') {
    const line=context.budgetAssignment
    if(!line||line.id!==payload.budgetLineId||line.category!==payload.category)throw Error('The budget assignment changed. Review it again.')
    return {before,after:{...(value||{}),[operation.targetId]:{...(value?.[operation.targetId]||{}),id:operation.targetId,category:line.category,budgetLineId:line.id}}}
  }
  if (operation.type === 'transaction.categorize') {
    if (!operation.targetId || !payload.category) throw new Error('A transaction and category are required.')
    return { before, after:{ ...(value || {}), [operation.targetId]:{ ...(value?.[operation.targetId] || {}), id:operation.targetId, ...(value?.[operation.targetId]?.budgetLineId?{budgetLineId:null}:{}), category:payload.category } } }
  }
  if (operation.type === 'transaction.update') {
    if (!operation.targetId) throw new Error('A bank transaction id is required.')
    const allowed=payload.category!==undefined&&value?.[operation.targetId]?.budgetLineId?{budgetLineId:null}:{}
    for(const field of ['name','category','notes','tags','goal','managementCategory'])if(payload[field]!==undefined)allowed[field]=clone(payload[field])
    return { before, after:{ ...(value || {}), [operation.targetId]:{ ...(value?.[operation.targetId] || {}), ...allowed, id:operation.targetId } } }
  }
  if (operation.type === 'transaction.rule.create') {
    const matchField=payload.matchField||'originalStatement',matchMode=payload.matchMode||'contains'
    const item={id:createId(),name:payload.title||`Categorize ${payload.matchText}`,createdDate:payload.createdDate,applyToExisting:Boolean(payload.applyToExisting),conditions:{originalStatement:{on:matchField==='originalStatement',match:matchMode,value:payload.matchText},merchantName:{on:matchField==='merchantName',match:matchMode,value:payload.matchText},accounts:{on:Boolean(payload.accountId),value:payload.accountId||''}},actions:{updateCategory:{on:true,value:payload.category}},splits:[]}
    if(payload.criteria)item.criteria=clone(payload.criteria)
    if(payload.vendorId)item.actions.assignVendor={on:true,value:payload.vendorId}
    return {before,after:[...(Array.isArray(value)?value:[]),item],createdId:item.id}
  }
  if(operation.type==='transaction.rule.update'){
    const items=Array.isArray(value)?value:[]
    const prior=items.find(item=>item.id===operation.targetId)
    if(!prior)throw Error('That categorization rule no longer exists. Refresh Brevity and try again.')
    const criteriaOnly=Object.keys(payload).length===1&&payload.criteria
    if(criteriaOnly&&![false,true].some(keep=>JSON.stringify(bothDirectionsCriteria(prior,keep))===JSON.stringify(payload.criteria)))throw Error('Rules changed. Review the matching criteria again.')
    const updated=criteriaOnly?{...prior,criteria:clone(payload.criteria)}:{...prior,name:payload.title||prior.name,createdDate:payload.createdDate,applyToExisting:payload.applyToExisting??Boolean(prior.applyToExisting),criteria:clone(payload.criteria),conditions:{accounts:payload.accountId===undefined?clone(prior.conditions?.accounts||{on:false,value:''}):{on:Boolean(payload.accountId),value:payload.accountId||''}},actions:{...prior.actions,updateCategory:{on:true,value:payload.category},...(payload.vendorId===undefined?{}:{assignVendor:{on:Boolean(payload.vendorId),value:payload.vendorId||''}})}}
    return {before,after:items.map(item=>item.id===operation.targetId?updated:item)}
  }
  if (operation.type === 'transaction.rule.reorder') {
    const items=Array.isArray(value)?value:[]
    const byId=new Map(items.map(rule=>[rule.id,rule]))
    const ids=payload.priority
    if(!Array.isArray(ids)||ids.length!==items.length||new Set(ids).size!==items.length||ids.some(id=>!byId.has(id)))throw Error('Rules changed. Refresh and review the latest order.')
    // The existing engine applies the last matching category last.
    return {before,after:ids.map(id=>byId.get(id)).reverse()}
  }
  if (operation.type === 'transaction.rule.delete') {
    const items=Array.isArray(value)?value:[]
    if(!items.some(item=>item.id===operation.targetId))throw new Error('That categorization rule no longer exists. Refresh Brevity and try again.')
    return {before,after:items.filter(item=>item.id!==operation.targetId)}
  }
  if (operation.type === 'budget.update') {
    if (operation.targetId !== payload.lineId) throw new Error('The reviewed budget line no longer matches the requested target.')
    return { before, after:applyBudgetTarget(value, payload, {changedAt:nowIso(context.now||(()=>new Date())),actor:context.actor}) }
  }
  if (operation.type === 'forecast.update') {
    if(Object.keys(payload).length===1&&payload.favorite!==undefined)return {before,after:setScenarioFavorite(value,operation.targetId,payload.favorite)}
    if(payload.scenarioAction==='delete')return {before,after:deleteScenario(value,operation.targetId,payload.scenarioKind)}
    if (payload.studioJson !== undefined) {
      const x=JSON.parse(payload.studioJson),assumptions=validateStudio(x.assumptions),baseline=validateStudio(x.baseline);
      const plans=value?.studioPlans||[],previous=plans.find(p=>p.id===operation.targetId);
      const plan={id:operation.targetId,assumptions,baseline,version:(previous?.version||0)+1,updatedAt:nowIso(context.now||(()=>new Date())),updatedBy:context.actor};
      return {before,after:{...(value||{}),...(x.useAsDefault?{studioDefaultFloor:assumptions.cashFloor,studioDefaultFloorVersion:assumptions.planningVersion||1}:{}),studioPlans:previous?plans.map(p=>p.id===plan.id?plan:p):[...plans,plan]}};
    }
    if (payload.scenarioImportJson !== undefined) {
      const imported=validateScenarioImport(JSON.parse(payload.scenarioImportJson))
      return {before,after:{...(value||{}),expenseMode:'scenario',planningExpense:imported.scenarios.find(s=>s.title==='Current State')?.planningExpense||imported.scenarios[0].planningExpense,scenarios:imported.scenarios.map(s=>({...s,favorite:value?.scenarios?.some(old=>old.id===s.id&&old.title===s.title&&old.favorite===true)||false})),workbookImport:{filename:imported.filename,sheet:imported.sheet,importedAt:nowIso(context.now||(()=>new Date())),importedBy:context.actor}}}
    }
    if (payload.recoveryJson !== undefined) {
      const assumptions=validateRecovery(JSON.parse(payload.recoveryJson))
      const plans=value?.recoveryPlans||[]
      const previous=plans.find(plan=>plan.id===operation.targetId)
      const timestamp=nowIso(context.now||(()=>new Date()))
      const revision={version:(previous?.version||0)+1,assumptions,changedAt:timestamp,changedBy:context.actor}
      const plan={id:operation.targetId,title:assumptions.title,owner:previous?.owner||context.actor,createdAt:previous?.createdAt||timestamp,classification:'hypothetical',...revision,history:[...(previous?.history||[]),revision]}
      return {before,after:{...(value||{}),recoveryPlans:previous?plans.map(item=>item.id===plan.id?plan:item):[...plans,plan]}}
    }

    if (['model','planningExpense','expenseMode'].includes(operation.targetId)) {
      const after = { ...(value || {}) }
      if (payload.planningExpense !== undefined) after.planningExpense = Math.max(0, Number(payload.planningExpense) || 0)
      if (payload.expenseMode !== undefined) {
        if (!['scenario', 'operating'].includes(payload.expenseMode)) throw new Error('Forecast expense mode must be scenario or operating.')
        after.expenseMode = payload.expenseMode
      }
      return { before, after }
    }
    let found = false
    const after = { ...(value || {}), scenarios:(value?.scenarios || []).map(scenario => {
      if (scenario.id !== operation.targetId) return scenario
      found = true
      const next = { ...scenario }
      for (const field of ['title', 'description', 'favorite', 'planningExpense']) if (payload[field] !== undefined) next[field] = payload[field]
      if (payload.incomeAction === 'create') {
        if ((scenario.incomes || []).some(income => income.id === payload.incomeId)) throw new Error('That forecast income id already exists. Refresh Brevity and try again.')
        const income = { id:payload.incomeId }
        for (const field of ['description', 'monthlyNet', 'annualGross', 'contribution', 'remote', 'employment', 'notes']) if (payload[field] !== undefined) income[field] = payload[field]
        next.incomes = [...(scenario.incomes || []), income]
      } else if (payload.incomeAction === 'delete') {
        if (!(scenario.incomes || []).some(income => income.id === payload.incomeId)) throw new Error('That forecast income record no longer exists. Refresh Brevity and try again.')
        next.incomes = (scenario.incomes || []).filter(income => income.id !== payload.incomeId)
      } else if (payload.incomeId) {
        let incomeFound = false
        next.incomes = (scenario.incomes || []).map(income => {
          if (income.id !== payload.incomeId) return income
          incomeFound = true
          const updated = { ...income }
          for (const field of ['description', 'monthlyNet', 'annualGross', 'contribution', 'remote', 'employment', 'notes']) if (payload[field] !== undefined) updated[field] = payload[field]
          return updated
        })
        if (!incomeFound) throw new Error('That forecast income record no longer exists. Refresh Brevity and ask again.')
      }
      return next
    }) }
    if (!found) throw new Error('That forecast scenario no longer exists. Refresh Brevity and ask again.')
    return { before, after }
  }
  if(operation.type === 'finance.reserve.set') return {before,after:{...value,cashReserveMinimum:payload.amount,cashReserveHistory:[...(value?.cashReserveHistory||[]),{amount:payload.amount,by:context.actor,at:nowIso(context.now||(()=>new Date()))}]}}
  if (operation.type === 'finance.statement.import') {
    const account=(value?.accounts||[]).find(a=>a.id===operation.targetId)
    if(!account?.plaidAccountId)throw Error('Select an existing linked account for statement history.')
    const rows=JSON.parse(payload.configJson),today=getHouseholdDateKey(new Date(context.now?context.now():Date.now()))
    if(!Array.isArray(rows)||!rows.length||rows.length>500)throw Error('Review 1–500 statement transactions at a time.')
    const imported=rows.map(row=>{
      if(row.localAccountId!==account.id||typeof row.id!=='string'||!row.id.startsWith(`statement:${account.id}:`)||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(row.date||'')||!Number.isFinite(Date.parse(row.date))||new Date(row.date).toISOString().slice(0,10)!==row.date||row.date>today||typeof row.name!=='string'||!row.name.trim()||!Number.isFinite(row.amount))throw Error('Invalid statement transaction or account.')
      return {id:row.id,localAccountId:account.id,date:row.date,name:row.name.slice(0,200),amount:Math.round(row.amount*100)/100,category:String(row.category||'Other').slice(0,100),source:'statement',pending:false,importedAt:nowIso(context.now||(()=>new Date())),importedBy:context.actor}
    })
    const existing=new Map((value?.statementTransactions||[]).map(row=>[row.id,row]))
    const retainedDates=new Set([...existing.values()].filter(row=>row.localAccountId===account.id).map(row=>row.date))
    if(imported.some(row=>!existing.has(row.id)&&retainedDates.has(row.date)))throw Error('This statement overlaps previously imported dates. Import a non-overlapping statement period to avoid duplicate cash movements.')
    imported.forEach(row=>{if(!existing.has(row.id))existing.set(row.id,row)})
    return {before,after:{...value,statementTransactions:[...existing.values()]}}
  }
  if (operation.type === 'finance.spending.review') {
    const previous=value?.spendingReviews?.[operation.targetId]
    const review={status:payload.status,notes:payload.notes||'',at:nowIso(context.now||(()=>new Date())),by:context.actor||'Household member'}
    return {before,after:{...value,spendingReviews:{...(value?.spendingReviews||{}),[operation.targetId]:{...review,history:[...(previous?.history||[]),review]}}}}
  }
  if (operation.type.startsWith('finance.close.') || operation.type.startsWith('finance.forecast-close.')) {
    const projected = operation.type.startsWith('finance.forecast-close.')
    const field = projected ? 'projectedClosingBalances' : 'dailyClosingBalances'
    const account = value?.accounts?.find(row => row.id === operation.targetId)
    if (!account || !['checking','savings'].includes(account.type)) throw new Error('Select an existing checking or savings account.')
    const date = operation.targetDate
    const now = (context.now || (()=>new Date()))()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date) throw new Error('Use a valid calendar date.')
    if (projected ? date <= getHouseholdDateKey(now) : date > getHouseholdDateKey(now)) throw new Error(projected ? 'A projected ending balance must be for a future date.' : 'An ending balance must be for today or an earlier date.')
    const dailyClosingBalances = { ...(value[field] || {}) }
    const closes = { ...(dailyClosingBalances[account.id] || {}) }
    if (operation.type.endsWith('.delete')) {
      if (!closes[date]) throw new Error('That recorded ending balance no longer exists.')
      delete closes[date]
    } else {
      if (!Number.isFinite(payload.amount)) throw new Error('Enter a valid ending balance.')
      closes[date] = {amount:Math.round(payload.amount * 100) / 100,source:projected ? 'user-projected' : 'user-recorded',notes:payload.notes || '',updatedAt:nowIso(()=>now),updatedBy:context.actor || 'Household member'}
    }
    dailyClosingBalances[account.id] = closes
    return {before, after:{...value,[field]:dailyClosingBalances}}
  }
  if (operation.type === 'finance.account.link') {
    const accounts = [...(value?.accounts || [])]
    const sourceId = String(payload.plaidAccountId || '')
    const original = accounts.find(account => account.id === operation.targetId)
    if (!original) throw new Error('That Brevity account no longer exists. Refresh Finance and review the current account list.')
    if (!sourceId) throw new Error('Choose a returned bank account before reviewing this link.')
    const alreadyUsed = accounts.find(account => account.id !== operation.targetId && account.plaidAccountId === sourceId)
    if (alreadyUsed) throw new Error(`That bank account is already linked to ${alreadyUsed.name || 'another Brevity account'}.`)
    if (original.plaidAccountId === sourceId) throw new Error('That bank account is already linked here. Refresh balances instead.')
    const sourceFields = ['plaidItemId','plaidName','plaidOfficialName','plaidType','plaidSubtype','institution','mask','plaidCurrentBalance','plaidAvailableBalance']
    const afterAccounts = accounts.map(account => {
      if (account.id !== operation.targetId) return account
      const next = { ...account, plaidAccountId:sourceId }
      sourceFields.forEach(field => { delete next[field] })
      return next
    })
    return { before, after:{ ...(value || {}), accounts:afterAccounts } }
  }
  if (operation.type === 'recurring.create') {
    const transactions = [...(value?.transactions || [])]
    const accounts = [...(value?.accounts || [])]
    const accountIds = new Set(accounts.map(item => item.id))
    if (!accountIds.has(payload.accountId)) throw new Error('That scheduled transaction account no longer exists. Refresh Brevity and review the current account list.')
    if (payload.transactionType === 'transfer' && !accountIds.has(payload.transferAccountId)) throw new Error('That scheduled transfer destination no longer exists. Refresh Brevity and review the current account list.')
    const item = {
      id:createId(),
      name:payload.title,
      amount:Number(payload.amount),
      type:payload.transactionType,
      freq:payload.frequency,
      start:payload.date || operation.targetDate,
      end:payload.endDate || '',
      cat:payload.transactionType === 'transfer' ? 'Transfer' : payload.category || 'Other',
      acct:payload.accountId,
      ...(payload.transactionType === 'transfer' ? { transferTo:payload.transferAccountId } : {}),
      ...(payload.notes ? { notes:payload.notes } : {}),
      ...(payload.vendorId?{vendorId:payload.vendorId}:{}),
      skips:[],
    }
    return { before, after:{ ...(value || {}), transactions:[...transactions, item] }, createdId:item.id }
  }
  if (operation.type === 'debt.create') {
    const changedAt=nowIso(context.now||(()=>new Date()))
    const item={id:createId(),...clone(payload),createdAt:changedAt,updatedAt:changedAt,updatedBy:context.actor||'Household member'}
    return{before,after:[...(Array.isArray(value)?value:[]),item],createdId:item.id}
  }
  if (operation.type === 'debt.update') {
    let found=false;const changedAt=nowIso(context.now||(()=>new Date()))
    const after=(Array.isArray(value)?value:[]).map(item=>{if(item.id!==operation.targetId)return item;found=true;return{...item,...clone(payload),updatedAt:changedAt,updatedBy:context.actor||'Household member'}})
    if(!found)throw new Error('That debt no longer exists. Refresh Finance and review the current debt list.')
    return{before,after}
  }
  if (operation.type === 'debt.delete') {
    const items=Array.isArray(value)?value:[]
    if(!items.some(item=>item.id===operation.targetId))throw new Error('That debt no longer exists. Refresh Finance and review the current debt list.')
    return{before,after:items.filter(item=>item.id!==operation.targetId)}
  }
  if (operation.type === 'debt.transaction.apply') {
    const items=Array.isArray(value)?value:[]
    if(items.some(item=>(item.payments||[]).some(payment=>payment.transactionId===payload.transactionId)))throw new Error('That bank transaction is already applied to a debt. Refresh Finance and review the current payment history.')
    let found=false;const changedAt=nowIso(context.now||(()=>new Date()))
    const after=items.map(item=>{
      if(item.id!==operation.targetId)return item
      found=true
      if(item.status==='Paid off'||Number(item.currentBalance)<=0)throw new Error('That debt is already paid off. Refresh Finance and choose an active debt.')
      const allocation=calculateDebtPayment(item,{amount:payload.amount},payload.nonPrincipalAmount)
      const payment={transactionId:payload.transactionId,date:payload.transactionDate,name:payload.transactionName,...allocation,interestMethod:item.interestMethod||'Amortized APR',appliedAt:changedAt,appliedBy:context.actor||'Household member'}
      return{...item,currentBalance:allocation.balanceAfter,status:allocation.balanceAfter<=0?'Paid off':item.status,payments:[payment,...(item.payments||[])],...(payload.paymentRule?{paymentRule:clone(payload.paymentRule),paymentMatchText:payload.paymentRule.matchText}:{}),updatedAt:changedAt,updatedBy:context.actor||'Household member'}
    })
    if(!found)throw new Error('That debt no longer exists. Refresh Finance and review the current debt list.')
    return{before,after}
  }
  if (operation.type === 'recurring.update' || operation.type === 'recurring.delete') {
    const transactions = [...(value?.transactions || [])]
    const original = transactions.find(item => item.id === operation.targetId)
    if (!original) throw new Error('That recurring record no longer exists. Refresh Brevity and ask again.')
    if (!operation.targetDate) throw new Error('Choose the occurrence date for this recurring change.')
    const scope = operation.selectedScope === 'this-and-future' ? 'future' : 'one'
    if (operation.type === 'recurring.update' && original.freq !== 'once' && scope === 'one' && (payload.frequency !== undefined || payload.endDate !== undefined)) {
      throw new Error('Frequency and end-date changes must apply to this and future items.')
    }
    const recurringChanges = {}
    if (payload.reconciliation) recurringChanges.reconciliation = { ...payload.reconciliation, approvedAt:nowIso(context.now || (()=>new Date())), approvedBy:context.actor || 'Household member' }
    else if (original.reconciliation) recurringChanges.reconciliation = null
    for (const field of ['amount', 'notes', 'vendorId']) if (payload[field] !== undefined) recurringChanges[field] = payload[field]
    if (payload.title !== undefined) recurringChanges.name = payload.title
    if (payload.category !== undefined) recurringChanges.cat = payload.category
    if (payload.frequency !== undefined) recurringChanges.freq = payload.frequency
    if (payload.endDate !== undefined) recurringChanges.end = payload.endDate
    if (payload.transactionType !== undefined) recurringChanges.type = payload.transactionType
    if (payload.accountId !== undefined) recurringChanges.acct = payload.accountId
    if (payload.transferAccountId !== undefined) recurringChanges.transferTo = payload.transferAccountId
    if (payload.transactionType !== undefined && payload.transactionType !== 'transfer') recurringChanges.transferTo = ''
    const comparison = {
      amount:[Number(payload.amount), Number(original.amount)],
      notes:[String(payload.notes ?? ''), String(original.notes ?? '')],
      title:[String(payload.title ?? ''), String(original.name ?? '')],
      category:[String(payload.category ?? ''), String(original.cat ?? '')],
      frequency:[String(payload.frequency ?? ''), String(original.freq ?? '')],
      endDate:[String(payload.endDate ?? ''), String(original.end ?? '')],
      transactionType:[String(payload.transactionType ?? ''), String(original.type ?? '')],
      accountId:[String(payload.accountId ?? ''), String(original.acct ?? '')],
      transferAccountId:[String(payload.transferAccountId ?? ''), String(original.transferTo ?? '')],
      date:[String(payload.date ?? ''), String(operation.targetDate ?? '')],
    }
    const meaningfulChange = Boolean(payload.reconciliation) || Object.keys(payload).some(field => comparison[field] && comparison[field][0] !== comparison[field][1])
    if (operation.type === 'recurring.update' && !meaningfulChange) throw new Error('That scheduled transaction already has the reviewed values. Refresh before preparing another change.')
    const accountIds = new Set((value?.accounts || []).map(item => item.id))
    if (payload.accountId !== undefined && !accountIds.has(payload.accountId)) throw new Error('That scheduled transaction account no longer exists. Refresh Brevity and review the current account list.')
    if (payload.transferAccountId && !accountIds.has(payload.transferAccountId)) throw new Error('That scheduled transfer destination no longer exists. Refresh Brevity and review the current account list.')
    const resultingType = recurringChanges.type ?? original.type
    const resultingAccount = recurringChanges.acct ?? original.acct
    const resultingTransferAccount = recurringChanges.transferTo ?? original.transferTo
    if (resultingType === 'transfer') {
      if (!resultingTransferAccount || resultingAccount === resultingTransferAccount) throw new Error('A scheduled transfer requires different source and destination accounts.')
      if (!accountIds.has(resultingAccount) || !accountIds.has(resultingTransferAccount)) throw new Error('The scheduled transfer account list changed. Refresh Brevity and review the current accounts.')
      if (payload.category !== undefined && payload.category !== 'Transfer') throw new Error('A scheduled transfer must use the Transfer category.')
      recurringChanges.cat = 'Transfer'
    } else if (payload.transferAccountId) {
      throw new Error('Only a forecast-only planned transfer can include a destination account.')
    }
    const destinationDate = payload.date || operation.targetDate
    const resultingEnd = recurringChanges.end !== undefined ? recurringChanges.end : original.end
    if (operation.type === 'recurring.update' && scope === 'future' && resultingEnd && resultingEnd < destinationDate && recurringChanges.freq !== 'once') {
      throw new Error('The reviewed series end date cannot be before its new effective date.')
    }
    if (payload.date !== undefined) recurringChanges.start = payload.date
    const result = operation.type === 'recurring.delete'
      ? deleteRecurringOccurrence(original, operation.targetDate, scope)
      : editRecurringOccurrence(original, recurringChanges, operation.targetDate, scope, createId, destinationDate)
    const deleteIds = new Set(result.deleteIds)
    const upserts = new Map(result.upserts.map(item => [item.id, item]))
    const afterTransactions = transactions.filter(item => !deleteIds.has(item.id) && !upserts.has(item.id))
    return { before, after:{ ...value, transactions:[...afterTransactions, ...upserts.values()] } }
  }
  throw new Error(`The ${operation.type} action is not supported by this executor.`)
}

const missingBlob=error=>error?.status===404||error?.statusCode===404||error?.name==='NotFoundError'
const readStoreEntry=async(store,key)=>{
  if(typeof store.getWithMetadata==='function')return store.getWithMetadata(key,{type:'json'}).catch(error=>{if(missingBlob(error))return null;throw error})
  const data=await store.get(key,{type:'json'}).catch(error=>{if(missingBlob(error))return null;throw error})
  return data==null?null:{data,etag:null}
}
const conditionalStoreJson=async(store,key,value,entry)=>{
  if(entry&&!entry.etag)throw Object.assign(new Error('Household data did not include a safe version marker. Refresh and review the current record before applying this action.'),{code:'VERSION_CONFLICT'})
  const options=entry?{onlyIfMatch:entry.etag}:{onlyIfNew:true}
  const result=await store.setJSON(key,value,options)
  if(result?.modified===false)throw Object.assign(new Error('Household data changed during this action. Refresh and review the newer version.'),{code:'VERSION_CONFLICT'})
  return result
}

export function createProductionActionResources({ now = () => new Date(), sharedStore, planStore, mealStore, sermonStore, vendorRepository, careStore } = {}) {
  const shared = sharedStore || getStore({ name:SHARED_STORE, consistency:'strong', siteID:process.env.NETLIFY_SITE_ID, token:process.env.NETLIFY_TOKEN })
  const plans = planStore || getStore({ name:PLAN_STORE, consistency:'strong', siteID:process.env.NETLIFY_SITE_ID, token:process.env.NETLIFY_TOKEN })
  let meals = mealStore
  const mealStorage = () => meals || (meals=getStore({ name:MEAL_STORE, consistency:'strong', siteID:process.env.NETLIFY_SITE_ID, token:process.env.NETLIFY_TOKEN }))
  const careStorage=()=>careStore||(careStore=getStore({name:'brevity-health-care',consistency:'strong'}))
  const careKey=`${HOUSEHOLD_ID}/care`
  const vendors = () => vendorRepository || (vendorRepository=productionVendorRepository())
  const sermons = sermonStore || plans
  const sharedKey = key => `${HOUSEHOLD_ID}/records/${key}`
  const planKey = date => `${HOUSEHOLD_ID}/daily-plans/${date}`
  const mealKey = date => `${HOUSEHOLD_ID}/days/${date}`
  const nutritionKey = (member,date) => `${HOUSEHOLD_ID}/nutrition/${member}/${date}`
  const nutritionTargetsKey = member => `${HOUSEHOLD_ID}/nutrition/${member}/targets`
  const activityKey=(member,date)=>`${HOUSEHOLD_ID}/activity/${member}/${date}`
  const memberContextKey = member => `${HOUSEHOLD_ID}/member-context/${member}`
  const activeSermonKey = `${HOUSEHOLD_ID}/spiritual/active-sermon`
  return {
    async read(resource) {
      if(resource===CARE_RESOURCE){const entry=await readStoreEntry(careStorage(),careKey),value=entry?.data;return {value:value||{items:[],audit:[]},version:Number(value?.version||0),missing:!value,etag:entry?.etag||null}}
      if(resource===VENDOR_RESOURCE)return vendors().read()
      if(resource.startsWith('activity:')){const [,member,date]=resource.split(':'),entry=await readStoreEntry(mealStorage(),activityKey(member,date)),value=entry?.data;return {value:value||{member,date,entries:[]},version:Number(value?.version||0),missing:!value,etag:entry?.etag||null}}

      if(resource.startsWith('member-context:')){
        const member=resource.slice('member-context:'.length),entry=await readStoreEntry(mealStorage(),memberContextKey(member)),value=entry?.data
        return {value:value||{member,preferences:{}},version:Number(value?.version||0),missing:!value,etag:entry?.etag||null}
      }
      if(resource===MEAL_SCHEDULE_RESOURCE){const entry=await readStoreEntry(mealStorage(),`${HOUSEHOLD_ID}/schedule`);return {value:entry?.data||{days:{}},version:Number(entry?.data?.version||0),etag:entry?.etag||null}}
      if(resource===RECIPE_RESOURCE){const entry=await readStoreEntry(mealStorage(),`${HOUSEHOLD_ID}/library/custom`);return {value:entry?.data||{meals:[],overrides:{}},version:Number(entry?.data?.version||0),etag:entry?.etag||null}}
      if(resource.startsWith('nutrition-targets:')){
        const member=resource.slice('nutrition-targets:'.length),entry=await readStoreEntry(mealStorage(),nutritionTargetsKey(member)),value=entry?.data
        return{value:value||{member},version:Number(value?.version||0),missing:!value,etag:entry?.etag||null}
      }
      if(resource.startsWith('nutrition:')){
        const [,member,date]=resource.split(':'),entry=await readStoreEntry(mealStorage(),nutritionKey(member,date)),value=entry?.data
        return{value:value||{member,date,entries:[]},version:Number(value?.version||0),missing:!value,etag:entry?.etag||null}
      }
      if (resource.startsWith('shared:')) { const key=resource.slice(7), entry=await readStoreEntry(shared,sharedKey(key)),record=entry?.data; return { value:record?.value ? JSON.parse(record.value) : key===SHARED_KEYS.finance?{accounts:[],transactions:[]}:key===SHARED_KEYS.overrides||key===SHARED_KEYS.budget?{}:[], version:Number(record?.version||0), missing:!record, record, etag:entry?.etag||null } }
      if (resource.startsWith('plan:')) {
        const date=resource.slice(5),entry=await readStoreEntry(plans,planKey(date)),value=entry?.data
        return { value:(await dailyOutcomes.resolveDailyOutcomes(plans,HOUSEHOLD_ID,date,value))||createEmptyDailyPlan(date), version:Number(value?.version||0), missing:!value, etag:entry?.etag||null }
      }
      if(resource.startsWith('meal:')){
        const date=resource.slice(5),entry=await readStoreEntry(mealStorage(),mealKey(date)),value=entry?.data
        const preview=value||createRollingMealDay(date,{householdId:HOUSEHOLD_ID,now:nowIso(now)})
        return{value:preview,version:Number(value?.version||0),missing:!value,etag:entry?.etag||null}
      }
      if(resource==='sermon:active'){
        const entry=await readStoreEntry(sermons,activeSermonKey),record=entry?.data
        return{value:record?.deleted?null:record||null,version:Number(record?.version||0),missing:!record||Boolean(record.deleted),record,etag:entry?.etag||null}
      }
      throw new Error(`Cannot read ${resource}.`)
    },
    async write(resource, value, expectedVersion, actor, mutationId = '') {
      if(resource===VENDOR_RESOURCE)return vendors().write(value,expectedVersion,actor,mutationId)
      const occurredAt=nowIso(now)
      if(resource===CARE_RESOURCE){const store=careStorage(),entry=await readStoreEntry(store,careKey),version=Number(entry?.data?.version||0);if(version!==expectedVersion)throw Object.assign(Error('Shared care changed after review. Refresh and try again.'),{code:'VERSION_CONFLICT'});const record={...value,version:version+1,updatedAt:occurredAt,updatedBy:actor,lastActionId:mutationId||''};await conditionalStoreJson(store,careKey,record,entry);return {value:record,version:record.version}}
      if(resource.startsWith('activity:')){
        const [,member,date]=resource.split(':'),store=mealStorage(),key=activityKey(member,date),entry=await readStoreEntry(store,key),version=Number(entry?.data?.version||0)
        if(version!==expectedVersion)throw Object.assign(Error('This activity log changed after review. Refresh and try again.'),{code:'VERSION_CONFLICT'})
        const record={...value,member,date,version:version+1,updatedAt:occurredAt,updatedBy:actor,lastActionId:mutationId||''}
        await conditionalStoreJson(store,key,record,entry);return {version:record.version,value:record}
      }

      if(resource.startsWith('member-context:')){
        const member=resource.slice('member-context:'.length),store=mealStorage(),key=memberContextKey(member),entry=await readStoreEntry(store,key),version=Number(entry?.data?.version||0)
        if(version!==expectedVersion)throw Object.assign(Error('Your preferences changed after review. Refresh and try again.'),{code:'VERSION_CONFLICT'})
        const record={...value,member,version:version+1,updatedAt:occurredAt,updatedBy:actor,lastActionId:mutationId||''}
        await conditionalStoreJson(store,key,record,entry);return {version:record.version,value:record}
      }
      if(resource===MEAL_SCHEDULE_RESOURCE){
        const storageKey=`${HOUSEHOLD_ID}/schedule`,store=mealStorage(),entry=await readStoreEntry(store,storageKey),version=Number(entry?.data?.version||0)
        if(version!==expectedVersion)throw Object.assign(Error('The meal calendar changed after review. Refresh and try again.'),{code:'VERSION_CONFLICT'})
        const record={...value,version:version+1,updatedAt:occurredAt,updatedBy:actor,lastActionId:mutationId||''}
        await conditionalStoreJson(store,storageKey,record,entry);return {version:record.version,value:record}
      }
      if(resource===RECIPE_RESOURCE){
        const storageKey=`${HOUSEHOLD_ID}/library/custom`,store=mealStorage(),entry=await readStoreEntry(store,storageKey),version=Number(entry?.data?.version||0)
        if(version!==expectedVersion)throw Object.assign(new Error('The recipe library changed after review. Ask Brevity to refresh it.'),{code:'VERSION_CONFLICT'})
        const record={...value,version:version+1,updatedAt:occurredAt,updatedBy:actor,lastActionId:mutationId||''}
        await conditionalStoreJson(store,storageKey,record,entry);return {version:record.version,value:record}
      }
      if(resource.startsWith('nutrition-targets:')){
        const member=resource.slice('nutrition-targets:'.length),storageKey=nutritionTargetsKey(member),store=mealStorage(),entry=await readStoreEntry(store,storageKey),current=entry?.data,version=Number(current?.version||0)
        if(version!==expectedVersion)throw Object.assign(new Error('Nutrition targets changed after review. Refresh and try again.'),{code:'VERSION_CONFLICT'})
        const record={...value,member,version:version+1,updatedAt:occurredAt,updatedBy:actor,lastActionId:mutationId||''}
        await conditionalStoreJson(store,storageKey,record,entry);return{version:record.version,value:record}
      }
      if(resource.startsWith('nutrition:')){
        const [,member,date]=resource.split(':'),storageKey=nutritionKey(member,date),store=mealStorage(),entry=await readStoreEntry(store,storageKey),current=entry?.data,version=Number(current?.version||0)
        if(version!==expectedVersion)throw Object.assign(new Error('The nutrition log changed after review. Refresh and try again.'),{code:'VERSION_CONFLICT'})
        const record={...value,member,date,version:version+1,updatedAt:occurredAt,updatedBy:actor,lastActionId:mutationId||''}
        await conditionalStoreJson(store,storageKey,record,entry);return{version:record.version,value:record}
      }
      if (resource.startsWith('shared:')) {
        const key=resource.slice(7), storageKey=sharedKey(key),entry=await readStoreEntry(shared,storageKey),current=entry?.data,version=Number(current?.version||0)
        if(version!==expectedVersion)throw Object.assign(new Error('Household data changed after your review. Refresh and try again.'),{code:'VERSION_CONFLICT'})
        const serialized=JSON.stringify(value), record={key,value:serialized,hash:hashValue(serialized),version:version+1,updatedAt:occurredAt,updatedBy:actor,...(current?.plaidAccountReceipt?{plaidAccountReceipt:current.plaidAccountReceipt}:{}),...(current?.plaidBalanceHistory?{plaidBalanceHistory:current.plaidBalanceHistory}:{}),...(mutationId?{lastActionId:mutationId}:{})}
        await conditionalStoreJson(shared,storageKey,record,entry); return { version:record.version, value }
      }
      if(resource.startsWith('meal:')){
        const date=resource.slice(5),storageKey=mealKey(date),store=mealStorage(),entry=await readStoreEntry(store,storageKey),current=entry?.data,version=Number(current?.version||0)
        if(version!==expectedVersion)throw Object.assign(new Error('The meal plan changed after your review. Refresh and try again.'),{code:'VERSION_CONFLICT'})
        const record={...value,date,version:version+1,updatedAt:occurredAt,updatedBy:actor,lastActionId:mutationId||''}
        await conditionalStoreJson(store,storageKey,record,entry);return{version:record.version,value:record}
      }
      if(resource==='sermon:active'){
        const entry=await readStoreEntry(sermons,activeSermonKey),current=entry?.data,version=Number(current?.version||0)
        if(version!==expectedVersion)throw Object.assign(new Error('The active sermon changed after your review. Refresh and try again.'),{code:'VERSION_CONFLICT'})
        const record=value==null
          ?{version:version+1,deleted:true,updatedAt:occurredAt,updatedBy:actor,lastActionId:mutationId||''}
          :{...withoutManagedMetadata(value),version:version+1,updatedAt:occurredAt,updatedBy:actor,lastActionId:mutationId||''}
        await conditionalStoreJson(sermons,activeSermonKey,record,entry)
        return{version:record.version,value:record.deleted?null:record}
      }
      const date=resource.slice(5),storageKey=planKey(date),entry=await readStoreEntry(plans,storageKey),current=entry?.data,version=Number(current?.version||0)
      if(version!==expectedVersion)throw Object.assign(new Error('The daily plan changed after your review. Refresh and try again.'),{code:'VERSION_CONFLICT'})
      const record={...value,date,version:version+1,updatedAt:occurredAt,updatedBy:actor,...(mutationId?{lastActionId:mutationId}:{})}
      await conditionalStoreJson(plans,storageKey,record,entry); return {version:record.version,value:record}
    },
  }
}

const withoutManagedMetadata = value => {
  if(!value||Array.isArray(value)||typeof value!=='object')return value
  const result=clone(value)
  delete result.version
  delete result.updatedAt
  delete result.updatedBy
  delete result.lastActionId
  return result
}
export const sameResourceValue=(resource,left,right)=>JSON.stringify(resource===CARE_RESOURCE||resource===MEAL_SCHEDULE_RESOURCE||resource===RECIPE_RESOURCE||resource.startsWith('plan:')||resource.startsWith('meal:')||resource.startsWith('nutrition:')||resource.startsWith('nutrition-targets:')||resource.startsWith('member-context:')||resource.startsWith('activity:')||resource==='sermon:active'?withoutManagedMetadata(left):left)===JSON.stringify(resource===CARE_RESOURCE||resource===MEAL_SCHEDULE_RESOURCE||resource===RECIPE_RESOURCE||resource.startsWith('plan:')||resource.startsWith('meal:')||resource.startsWith('nutrition:')||resource.startsWith('nutrition-targets:')||resource.startsWith('member-context:')||resource.startsWith('activity:')||resource==='sermon:active'?withoutManagedMetadata(right):right)
export const resourceLastWriter=(resource,current)=>resource===VENDOR_RESOURCE||resource.startsWith('shared:')||resource==='sermon:active'?current?.record?.updatedBy:current?.value?.updatedBy
export const resourceLastActionId=(resource,current)=>resource===VENDOR_RESOURCE||resource.startsWith('shared:')||resource==='sermon:active'?current?.record?.lastActionId:current?.value?.lastActionId

export function assertExactExpectedVersions(proposal, operations = proposal?.operations || []) {
  const resources=new Set(operations.filter(operation=>!operation.type?.startsWith('calendar.')).map(resourceForOperation))
  for(const resource of resources){
    const hasVersion=Object.prototype.hasOwnProperty.call(proposal?.expectedVersions||{},resource)
    const version=proposal?.expectedVersions?.[resource]
    if(!hasVersion||typeof version!=='number'||!Number.isInteger(version)||version<0){
      throw Object.assign(new Error('This proposal does not retain an exact reviewed record version. Refresh and prepare a new Action Mode review.'),{code:'VERSION_CONFLICT'})
    }
  }
  return true
}

// Prepare every before/after image before the first mutation. The returned
// plan is safe to persist in the Action Mode recovery journal.
export async function prepareRecordOperations({ proposal, selections = {}, session, permissions, resources, now = () => new Date(), createId = randomUUID, vendorVaultFactory=productionVendorVault }) {
  const operations = proposal.operations.map(operation => selectedOperation(operation, selections[operation.id]))
  assertExactExpectedVersions(proposal,operations)
  const grouped = new Map()
  for (const operation of operations) {
    if (operation.type.startsWith('calendar.')) continue
    const resource = resourceForOperation(operation)
    if (!grouped.has(resource)) grouped.set(resource, [])
    grouped.get(resource).push(operation)
  }
  const prepared=[]
  for (const [resource, resourceOperations] of grouped) {
    const current=await resources.read(resource); let value=current.value
    const reviewedVersion=proposal.expectedVersions[resource]
    if(resource.startsWith('plan:')&&(current.value?.outcomesInheritedFrom||proposal.expectedOutcomeSources?.[resource])&&proposal.expectedOutcomeSources?.[resource]!==JSON.stringify([current.value?.outcomesInheritedFrom||'',current.value?.topPriorities||[]]))throw Object.assign(new Error('The standing outcomes changed after review. Refresh and review again.'),{code:'VERSION_CONFLICT'})
    if(Number(current.version)!==reviewedVersion)throw Object.assign(new Error('Household data changed after your review. Refresh and try again.'),{code:'VERSION_CONFLICT'})
    for(const operation of resourceOperations){
      if(operation.type.startsWith('orchestration.')&&!phaseOneEnabled())throw Error('GOV-001 has not been activated.')
      const orchestrationCase=operation.type==='orchestration.case.update'?await validateOrchestrationCase({operation,resources,session}):null
      if(operation.type==='meal.schedule.update'){
        if(!operation.mealContext?.days||!operation.mealContext?.versions)throw Error('Refresh the meal calendar before reviewing this change.')
        for(const [dependency,version] of Object.entries(operation.mealContext.versions)){if((await resources.read(dependency)).version!==version)throw Object.assign(Error('A recipe or meal changed after review. Refresh and try again.'),{code:'VERSION_CONFLICT'})}
      }
      const governanceContext=GOVERNANCE_TYPES.includes(operation.type)?await validateGovernance({operation,resources,session,proposal,value,now:now(),model:operation.type==='orchestration.coordination.update'?await loadOrchestration({resources,session,date:operation.targetDate}):null}):null
      let budgetAssignment=null
      if(operation.type==='transaction.bulk.update'){
        const bank=await resources.read('shared:plaid_actuals_cache');if(bank.version!==operation.payload.sourceVersion)throw Object.assign(Error('Bank activity changed. Refresh and select the records again.'),{code:'VERSION_CONFLICT'});const rows=new Map((bank.value||[]).map(row=>[row.id,row]));if(operation.payload.transactionIds.some(id=>!rows.has(id)||rows.get(id).pending||isTransferTransaction(rows.get(id))))throw Error('Select existing posted non-transfer transactions.');if(operation.payload.vendorId){const directory=await resources.read(VENDOR_RESOURCE);if(!directory.value?.vendors?.some(v=>v.id===operation.payload.vendorId&&!v.archived&&vendorVisible(v,session)))throw Error('Choose an available vendor.')}
      }
      if(operation.type==='transaction.allocate'){
        const bank=await resources.read('shared:plaid_actuals_cache'),finance=await resources.read('shared:lslj_finance_v9'),budget=await resources.read('shared:lslj_budget_v1')
        const transaction=bank.value?.find(row=>row.id===operation.targetId)
        if(!transaction||transaction.pending||isTransferTransaction(transaction))throw Error('Choose an existing posted non-transfer bank transaction.')
        budgetAssignment=assignedBudgetLine({...transaction,budgetLineId:operation.payload.budgetLineId},buildBudgetLines(finance.value?.transactions||[],budget.value||{}),buildUniquePlaidAccountMap(finance.value?.accounts||[]))
        if(!budgetAssignment||budgetAssignment.category!==operation.payload.category)throw Error('The selected budget line or account changed. Refresh and select it again.')
      }
      const record=recordForOperation(value,operation)
      const permission=permissionForOperation({operation,member:session.member,role:session.role,permissions,currentRecord:record})
      if(!permission.allowed)throw Object.assign(new Error(permission.reason),{code:'FORBIDDEN'})
      if(['vendor.login.attach','vendor.document.attach'].includes(operation.type)){
        const saved=await vendorVaultFactory().metadata(operation.targetId,operation.payload.blobId)
        const kind=operation.type==='vendor.login.attach'?'login':'document'
        if(saved.kind!==kind||saved.vendorId!==operation.targetId)throw new Error('This protected upload belongs to a different vendor or data type.')
        if(kind==='document'&&['fileName','mimeType','size'].some(key=>saved.metadata[key]!==operation.payload[key]))throw new Error('The document metadata changed after upload.')
      }
      if(operation.type==='vendor.expense.link'){
        const planned=operation.payload.expenseKind==='planned',source=await resources.read(planned?'shared:lslj_finance_v9':'shared:plaid_actuals_cache')
        const items=planned?source.value?.transactions:source.value
        if(!Array.isArray(items)||!items.some(item=>item.id===operation.payload.expenseId))throw new Error('That expense no longer exists. Refresh Finance.')
      }
      if(['transaction.rule.create','transaction.rule.update','recurring.create','recurring.update','debt.create','debt.update','project.create','project.update'].includes(operation.type)&&operation.payload?.vendorId){
        const staged=prepared.find(change=>change.resource===VENDOR_RESOURCE)
        const directory=staged?{value:staged.after}:await resources.read(VENDOR_RESOURCE)
        if(!directory.value?.vendors?.some(v=>v.id===operation.payload.vendorId&&!v.archived&&vendorVisible(v,session)))throw new Error('Choose an available vendor you can access for this record.')
      }
      if(operation.type==='recurring.update'&&operation.payload.reconciliation){
        const bank=await resources.read('shared:plaid_actuals_cache')
        const evidence=operation.payload.reconciliation
        const report=evidence.manual ? null : buildAutoReconciliationReport({scheduled:value.transactions,actuals:Array.isArray(bank.value)?bank.value:[],accounts:value.accounts,today:getHouseholdDateKey(now())})
        const match=evidence.manual
          ? manualReconciliationRow({scheduled:value.transactions,actuals:Array.isArray(bank.value)?bank.value:[],accounts:value.accounts,planId:operation.targetId,actualId:evidence.actualId,occurrenceDate:operation.targetDate})
          : report.suggestions.find(row=>row.plan.id===operation.targetId&&row.occurrenceDate===operation.targetDate&&row.actual.id===evidence.actualId)
        if(!match||Object.keys(match.evidence).some(key=>match.evidence[key]!==evidence[key])) throw Object.assign(new Error('The planned or posted charge changed, was already reconciled, or no longer has a unique match. Refresh the reconciliation report.'),{code:'VERSION_CONFLICT'})
      }
      const result=applyRecordOperation(value,operation,createId,{now,actor:session.member,recordVersion:current.version,orchestrationCase,governanceContext,budgetAssignment}); value=result.after
    }
    prepared.push({resource,before:current.value,after:value,beforeVersion:current.version,afterVersion:current.version+1})
  }
  const recoveryActivation=operations.find(op=>op.type==='orchestration.recovery.update'&&op.payload.intent==='activate')
  if(recoveryActivation){
    const governance=prepared.find(change=>change.resource==='shared:brevity_orchestration_v1')
    const schedule=prepared.find(change=>change.resource==='shared:brevity_household_schedule_v1')
    const plan=governance?.after?.recovery?.[recoveryActivation.targetId]
    if(plan)plan.activatedOverrides=Object.fromEntries(plan.operations.map(op=>{const key=`${op.targetId}:${op.targetDate}`;return [key,structuredClone(schedule?.after?.routineOverrides?.[key]||null)]}))
  }
  return {operations,prepared,preparedAt:nowIso(now)}
}

// A retry may arrive after storage accepted a conditional write but before
// the function persisted the journal's `mutated` state. In that case the
// exact version, writer marker, and planned value prove that this write is the
// one being recovered. Any other newer version remains a hard conflict.
export async function commitPreparedRecordOperations({ prepared = [], session, resources, mutationId = '' }) {
  const actor=`Ask Brevity · ${session.member}`
  const changes=[]
  for(const change of prepared){
    const current=await resources.read(change.resource)
    if(Number(current.version)===Number(change.beforeVersion)){
      const saved=await resources.write(change.resource,change.after,change.beforeVersion,actor,mutationId)
      changes.push({...change,after:saved.value,afterVersion:saved.version})
      continue
    }
    const recovered=Number(current.version)===Number(change.afterVersion)
      &&(mutationId?resourceLastActionId(change.resource,current)===mutationId:resourceLastWriter(change.resource,current)===actor)
      &&sameResourceValue(change.resource,current.value,change.after)
    if(!recovered)throw Object.assign(new Error('Household data changed while Action Mode was recovering. Refresh and review the newer version.'),{code:'VERSION_CONFLICT'})
    changes.push({...change,after:current.value,afterVersion:current.version})
  }
  return changes
}

export async function executeRecordOperations({ proposal, selections = {}, session, permissions, resources, now = () => new Date() }) {
  const plan=await prepareRecordOperations({proposal,selections,session,permissions,resources,now})
  const changes=await commitPreparedRecordOperations({prepared:plan.prepared,session,resources})
  return { operations:plan.operations, changes, executedAt:nowIso(now) }
}

export async function captureExpectedVersions(proposal, resources) {
  const expectedVersions={},expectedOutcomeSources={},snapshots=new Map(),operations=[]
  for(const operation of proposal.operations){
    if(operation.type.startsWith('calendar.')){operations.push(operation);continue}
    const resource=resourceForOperation(operation)
    if(!snapshots.has(resource)){
      const snapshot=await resources.read(resource),version=snapshot.version
      if(typeof version!=='number'||!Number.isInteger(version)||version<0)throw Object.assign(new Error('Household data did not provide an exact version for Action Mode review.'),{code:'VERSION_CONFLICT'})
      expectedVersions[resource]=version;snapshots.set(resource,snapshot)
      if(resource.startsWith('plan:'))expectedOutcomeSources[resource]=JSON.stringify([snapshot.value?.outcomesInheritedFrom||'',snapshot.value?.topPriorities||[]])
    }
    if(operation.type==='meal.schedule.update'){
      const command=normalizeMealScheduleCommand(operation.payload.commandJson),days={},versions={}
      const libraryState=await resources.read(RECIPE_RESOURCE),library=resolvedRecipes(libraryState.value)
      versions[RECIPE_RESOURCE]=libraryState.version
      if(command.mealId&&!command.recipe&&library.some(meal=>meal.id===command.mealId&&!mealReadyForPlanning(meal)))throw Error('Review the imported recipe’s nutrition, ingredients, directions and serving yield before planning it.')
      if(command.mealId&&!library.some(meal=>meal.id===command.mealId))throw Error('That saved recipe is no longer available.')
      await Promise.all(scheduleCommandDates(command,snapshots.get(resource).value).map(async date=>{const source=await resources.read(`meal:${date}`);days[date]=refreshAutomaticDay(command.kind==='generate'?createRollingMealDay(date):source.value,library);versions[`meal:${date}`]=source.version}))
      if(command.kind==='generate'){
        const dates=scheduleCommandDates(command,snapshots.get(resource).value)
        const neighborDates=[...Array.from({length:6},(_,i)=>addMealDays(dates[0],-6+i)),...Array.from({length:6},(_,i)=>addMealDays(dates.at(-1),i+1))]
        const neighbors=await Promise.all(neighborDates.map(async date=>{const source=await resources.read(`meal:${date}`);versions[`meal:${date}`]=source.version;return resolveMealDay(effectiveMealDay(refreshAutomaticDay(source.value,library),snapshots.get(resource).value),library)}))
        const generated=generateSafeMealRange(dates,{previous:neighbors[5],next:neighbors[6],previousDays:neighbors.slice(0,6),nextDays:neighbors.slice(6),library})
        for(const date of dates)days[date]={...days[date],meals:Object.fromEntries(Object.entries(generated[date]).map(([slot,meal])=>[slot,meal?.id||null]))}
      }
      const after=applyMealScheduleCommand(snapshots.get(resource).value,command,days)
      const mealReview=scheduleCommandDates(command,snapshots.get(resource).value).map(date=>{const day=resolveMealDay(effectiveMealDay(days[date],after),library);return `${date}: ${Object.entries(day.resolvedMeals).map(([slot,meal])=>`${slot}: ${meal?.name||'No meal'} (${day.servings?.[slot]??6} people)${day.skippedMembers?.[slot]?.length?`; skipped for: ${day.skippedMembers[slot].join(', ')}`:''}`).join('; ')}`})
      operations.push({...operation,mealContext:{days,versions},mealReview});continue
    }
    // This identity comes from the same stored version used at execution, never
    // from the agent-authored summary or payload. Old proposals stay ineligible.
    if(['assignment.update','household.schedule.block.update'].includes(operation.type)){
      const saved=recordForOperation(snapshots.get(resource).value,operation)
      const fields=['title','owner','date','startTime','endTime','status']
      const voiceTarget=saved?.id===operation.targetId&&typeof saved.title==='string'&&saved.title.trim()?{id:saved.id,resource,version:expectedVersions[resource],...Object.fromEntries(fields.filter(key=>typeof saved[key]==='string').map(key=>[key,saved[key]]))}:null
      operations.push({...operation,voiceTarget})
    }else operations.push(operation)
  }
  return {...proposal,operations,expectedVersions,expectedOutcomeSources}
}
