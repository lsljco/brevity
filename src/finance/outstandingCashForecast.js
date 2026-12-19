import {variableBill,cardIdentityConflict} from './financeIdentity.js'
import {isCategoryAllowancePlan} from './categoryAllowancePlans.js'
import {transfersCrossingCashScope,mortgageFundingMatches,policyCategory,abbreviatedEmployer,expenseSourceMatches,incomeSourceMatches,withinCashMatchTolerance} from './cashSourceIdentity.js'
import { isTransferTransaction } from './reportingData.js'
import {applyBudgetAllowances} from './budgetAllowances.js'
import { buildProjection, today0, toISO, parseISODate, addDays } from './projection.js'
import { buildUniquePlaidAccountMap } from './calendarSemantics.js'
import { normalizeMerchantName } from './financialTruth.js'
import { approvedReconciliationMatches } from './autoReconciliation.js'

const cents = value => Math.round(Number(value || 0) * 100)
const categoryLabel = value => String(value || '').toLowerCase().replace(/['’]/g, '').replace(/[_\s]+/g, ' ').trim()

// A bank memo can identify only the insurer while the accounting category
// identifies the policy. Require a specific title and the full scheduled debit.
function matchesExpenseTitle(plan, actual) {
  if (plan.type !== 'expense' || isTransferTransaction(actual) || isTransferTransaction(plan)) return false
  const policy=policyCategory(plan.name)
  if(policy && policy===policyCategory(actual.category||actual.cat))return true
  const title = categoryLabel(plan.name)
  return title.includes(' ') && title === categoryLabel(actual.category || actual.cat)
}

const dayNumber = date => Date.parse(`${date}T12:00:00Z`) / 86400000
const genericIncomeWords = new Set(['income','payroll','severance','salary','deposit','transfer','payment','credit','debit','funds','direct','bank','checking','savings','account','pending','telephone','online','monthly','weekly','family','household','larry','lorenzo','terica','nyla','javin','isaiah'])
// Generic household labels can lack an employer name. Only a same-day
// payroll credit within one cent is eligible (bank rounding versus the plan);
// payroll credit is eligible; the one-to-one edge check below rejects ambiguity.
function genericPayrollMatch(plan, actual) {
  const words = normalizeMerchantName(plan).split(' ').filter(word => word.length >= 4 && !genericIncomeWords.has(word))
  const description = [actual.name, actual.originalStatement, actual.original_description].filter(Boolean).join(' ').toLowerCase()
  return plan.type === 'income' && words.length === 0 && !abbreviatedEmployer(plan)
    && /\b(payroll|salary)\b/.test(description)
    && !/\b(transfer|refund|reversal)\b/.test(description)
}

// Read-only realization of individual occurrences. Bank IDs are consumed once;
// amount/date alone never establishes that a scheduled payment has cleared.
export function buildOutstandingCashForecast(accounts, transactions, actuals = [], options = {}) {
  if (!accounts.length) return new Map()
  const today = options.today || toISO(today0())
  const accountMap = buildUniquePlaidAccountMap(accounts)
  const ids = new Set(accounts.map(account => account.id))
  const ledgerIds = new Set(accounts.filter(account => Object.values(accountMap).includes(account.id) && Number.isFinite(account.plaidCurrentBalance)).map(account => account.id))
  const current = accounts.reduce((sum, account) => sum + cents(ledgerIds.has(account.id) ? account.plaidCurrentBalance : account.balance), 0)
  // Available cash is the bank's authoritative spendable snapshot. Its holds
  // must not be subtracted again from a separately refreshed transaction feed.
  const availableIds = new Set(accounts.filter(account => ledgerIds.has(account.id) && Number.isFinite(account.plaidAvailableBalance)).map(account => account.id))
  const anchor = accounts.reduce((sum, account) => sum + cents(availableIds.has(account.id) ? account.plaidAvailableBalance : ledgerIds.has(account.id) ? account.plaidCurrentBalance : account.balance), 0)
  // Generic projection supplies recurrence expansion and past estimates only.
  const projection = buildProjection(accounts, transactions, options.days ?? 365, {}, options.pastDays ?? 365, current / 100, parseISODate(today))
  const scoped = actuals.filter(actual => actual.id && !actual._deleted && ids.has(accountMap[actual.accountId]) && Number.isFinite(Number(actual.amount)) && parseISODate(actual.date) && actual.date <= today)
  const superseded = new Set(scoped.filter(actual => !actual.pending).map(actual => actual.pendingTransactionId).filter(Boolean))
  const bank = [...new Map(scoped.filter(actual => !actual.pending || !superseded.has(actual.id)).map(actual => [actual.id, actual])).values()]
  // Historical cash must include outstanding authorizations on their own dates,
  // without changing the posted ledger or subtracting them again today.
  const pendingThrough = date => bank.filter(row => row.pending && row.date <= date).reduce((sum,row) => sum - cents(row.amount), 0)
  const pending = bank.filter(actual => actual.pending && ledgerIds.has(accountMap[actual.accountId]) && !availableIds.has(accountMap[actual.accountId]))
  const pendingDelta = pending.reduce((sum, actual) => sum - cents(actual.amount), 0)
  const occurrences = []
  for (const [date, point] of projection) {
    if (date > toISO(addDays(parseISODate(today), 14))) continue
    for (const plan of point.txns) occurrences.push({ date, plan, key:`${date}:${plan.id}`, matches:[] })
  }
  const used = new Set()
  const assigned = new Map()
  // Transfers require matching each in-scope leg independently.
  const legs = occurrence => occurrence.plan.type === 'transfer'
    ? [{ acct:occurrence.plan.acct, amount:cents(occurrence.plan.amount) }, { acct:occurrence.plan.transferTo, amount:-cents(occurrence.plan.amount) }].filter(leg => ids.has(leg.acct))
    : [{ acct:occurrence.plan.acct, amount:cents(occurrence.plan.amount) * (occurrence.plan.type === 'income' ? -1 : 1) }]
  const candidates = occurrences.flatMap(occurrence => legs(occurrence).map((leg, index) => ({ ...occurrence, leg, key:`${occurrence.key}:${index}` })))
  // Saved user choices take precedence over inferred source matches, including
  // the explicit posted replacement of a previously selected pending row.
  for(const candidate of candidates){
    const actual=bank.find(row=>!used.has(row.id)&&approvedReconciliationMatches(candidate.plan,row,candidate.date,accountMap))
    if(actual){assigned.set(candidate.key,actual);used.add(actual.id)}
  }
  const matches = (candidate, actual, exactDate) => {
    if (candidate.leg.acct !== accountMap[actual.accountId]) return false
    if (approvedReconciliationMatches(candidate.plan, actual, candidate.date, accountMap)) return true
    if (candidate.plan.reconciliation || mortgageFundingMatches(candidate.plan,actual)) return false
    if (exactDate ? candidate.date !== actual.date : Math.abs(dayNumber(candidate.date) - dayNumber(actual.date)) > 7) return false
    if (isCategoryAllowancePlan(candidate.plan) || cardIdentityConflict(candidate.plan,actual)) return false
    if (Math.sign(candidate.leg.amount) !== Math.sign(cents(actual.amount))) return false
    const distance = Math.abs(dayNumber(candidate.date)-dayNumber(actual.date))
    if (variableBill(candidate.plan,actual,distance)) {
      if (candidate.plan.vendorId && actual.vendorId && candidate.plan.vendorId!==actual.vendorId) return false
      // An underpayment needs confirmation. Never infer early settlement of a future bill.
      if (candidate.date<=today && cents(actual.amount)>=candidate.leg.amount) return true
      if (cents(actual.amount)<candidate.leg.amount) return false
    }
    // A unique same-day source identity can reconcile a different posted amount.
    const payrollIdentity=incomeSourceMatches(candidate.plan,actual)&&withinCashMatchTolerance(candidate.plan,actual)
    if (!exactDate && candidate.leg.amount !== cents(actual.amount) && !payrollIdentity) return false
    if (candidate.plan.type==='expense' && cents(actual.amount)<candidate.leg.amount && !withinCashMatchTolerance(candidate.plan,actual)) return false
    if (candidate.plan.vendorId && actual.vendorId) return candidate.plan.vendorId === actual.vendorId
    if (exactDate && Math.abs(candidate.leg.amount-cents(actual.amount)) <= 1 && genericPayrollMatch(candidate.plan, actual)) return true
    if (exactDate && candidate.leg.amount === cents(actual.amount) && matchesExpenseTitle(candidate.plan, actual)) return true
    const name = normalizeMerchantName(candidate.plan)
    const expenseIdentity=expenseSourceMatches(candidate.plan,actual)&&withinCashMatchTolerance(candidate.plan,actual)
    return Boolean(name && (name === normalizeMerchantName(actual) || expenseIdentity || payrollIdentity || (exactDate&&incomeSourceMatches(candidate.plan,actual,{allowContributor:false}))))
  }
  const assignUniqueMatches = edges => {
    const perPlan = new Map(), perBank = new Map()
    for (const edge of edges) {
      perPlan.set(edge.candidate.key, (perPlan.get(edge.candidate.key) || 0) + 1)
      perBank.set(edge.actual.id, (perBank.get(edge.actual.id) || 0) + 1)
    }
    for (const { candidate, actual } of edges) {
      if (perPlan.get(candidate.key) !== 1 || perBank.get(actual.id) !== 1) continue
      assigned.set(candidate.key, actual)
      used.add(actual.id)
    }
  }
  for (const exactDate of [true, false]) {
   // Prefer exact amounts, then penny rounding, before wider source variances.
   // Otherwise a small paycheck with the same employer can compete with a
   // rounded large paycheck and prevent either occurrence from realizing.
   // A corrected payroll credit must not compete with the original credit.
   for (const amountPass of ['exact','rounding','variance']) {
    const edges = candidates.filter(candidate => !assigned.has(candidate.key)).flatMap(candidate => bank.filter(actual => !used.has(actual.id) && (amountPass==='variance' || Math.abs(candidate.leg.amount-cents(actual.amount)) <= (amountPass==='rounding'?1:0)) && matches(candidate, actual, exactDate)).map(actual => ({ candidate, actual })))
    assignUniqueMatches(edges)
   }
  }

  // Keep the difference on a unique same-day partial card payment open.
  const partials=new Set()
  const partialEdges=candidates.filter(c=>!assigned.has(c.key)&&!c.plan.reconciliation&&/capital one/i.test(c.plan.name))
    .flatMap(c=>bank.filter(t=>!used.has(t.id)&&c.date===t.date&&accountMap[t.accountId]===c.leg.acct&&
      (!c.plan.vendorId||!t.vendorId||c.plan.vendorId===t.vendorId)&&cents(t.amount)<c.leg.amount&&variableBill(c.plan,t,0))
      .map(actual=>({candidate:c,actual})))
  assignUniqueMatches(partialEdges)
  for(const {candidate} of partialEdges)if(assigned.has(candidate.key))partials.add(candidate.key)
  // Match a named mortgage funding debit after trying ordinary bank payments.
  // This reflects cash leaving the selected account, even while the transfer is pending.
  const funding = transfersCrossingCashScope(accounts, bank)
  if (funding.size > 0) {
    const edges = candidates.filter(candidate=>!assigned.has(candidate.key)&&!candidate.plan.reconciliation&&candidate.plan.type==='expense')
      .flatMap(candidate=>bank.filter(actual=>!used.has(actual.id)&&
        candidate.leg.acct===accountMap[actual.accountId]&&candidate.leg.amount===cents(actual.amount)&&
        Math.abs(dayNumber(candidate.date)-dayNumber(actual.date))<=1&&funding.has(actual.id)&&mortgageFundingMatches(candidate.plan,actual)
      ).map(actual=>({candidate,actual})))
    assignUniqueMatches(edges)
  }
  const reconcile = options.reconcile !== false
  const yesterday = toISO(addDays(parseISODate(today), -1))
  const verifiedClose = options.recordedClosingBalances?.[yesterday] ?? options.closingBalances?.[yesterday]
  const reconstructedClose = options.reconstructedBalances?.[yesterday]
  const snapshot = options.balanceHistory?.find(row => row.date === yesterday && accounts.every(account => Number.isFinite(row.balances?.[account.plaidAccountId])))
  const observed = snapshot ? accounts.reduce((sum,account) => sum + cents(snapshot.balances[account.plaidAccountId]),0) : null
  const opening = Number.isFinite(verifiedClose) ? cents(verifiedClose)
    : Number.isFinite(reconstructedClose) ? cents(reconstructedClose)
    : observed !== null ? observed
    : current + bank.filter(row => !row.pending && row.date === today).reduce((sum,row) => sum + cents(row.amount), 0)
  const priorPendingDelta = pendingThrough(yesterday)
  const availableOpening = Number.isFinite(verifiedClose) ? opening : opening + priorPendingDelta
  const newPendingDelta = pendingThrough(today) - priorPendingDelta
  const postedTodayDelta = bank.filter(row => !row.pending && row.date === today).reduce((sum,row) => sum - cents(row.amount), 0)
  const openingSource = Number.isFinite(verifiedClose) ? 'verified-close'
    : Number.isFinite(reconstructedClose) ? 'reconstructed-close' : 'estimated-opening'
  // Planned mode follows occurrence dates only. A pending/late-posted match
  // must not move yesterday's scheduled income or expense into today: the
  // opening snapshot may already include it. Bank timing belongs exclusively
  // to reconciled mode; changing a plan's date requires an explicit reschedule.
  let balance = reconcile ? anchor + pendingDelta : opening
  for (const [date, point] of projection) {
    if (date < today) {
      const recorded = options.recordedClosingBalances?.[date]
      const reconstructed = options.reconstructedBalances?.[date]
      const realization=point.txns.map(plan=>{const occurrence={date,plan,key:`${date}:${plan.id}`};let delta=0;const statuses=legs(occurrence).map((leg,index)=>{const actual=assigned.get(`${occurrence.key}:${index}`);if(partials.has(occurrence.key+':'+index)){
        delta+=cents(actual.amount)-leg.amount
        return {status:'partial',actualId:actual.id,actualAmount:Number(actual.amount),plannedAmount:leg.amount/100}
      }
      if(!actual)delta-=leg.amount;return actual?{status:actual.pending?'pending':'posted',actualId:actual.id,actualAmount:Number(actual.amount),plannedAmount:leg.amount/100,variance:(Math.abs(cents(actual.amount))-Math.abs(leg.amount))/100}:{status:'expected'}});return {id:plan.id,name:plan.name,delta:delta/100,statuses}})
      projection.set(date, {...point, realization, bal:Number.isFinite(recorded) ? recorded : Number.isFinite(reconstructed) ? (cents(reconstructed)+pendingThrough(date))/100 : undefined, postedBalance:Number.isFinite(reconstructed)?reconstructed:undefined, historicalPendingDelta:pendingThrough(date)/100,
        balanceSource:Number.isFinite(recorded) ? 'user-recorded' : Number.isFinite(reconstructed) ? 'reconstructed' : 'unavailable'})
      continue
    }
    let remaining = 0
    const realization = point.txns.map(plan => {
      const occurrence = { date, plan, key:`${date}:${plan.id}` }
      let delta = 0
      const statuses = legs(occurrence).map((leg, index) => {
        const actual = assigned.get(`${occurrence.key}:${index}`)
        if(reconcile&&partials.has(occurrence.key+':'+index)){
          delta+=cents(actual.amount)-leg.amount
          return {status:'partial',actualId:actual.id,actualAmount:Number(actual.amount),plannedAmount:leg.amount/100}
        }
        // Pending rows are already applied above if a posted-ledger anchor exists.
        // Otherwise available/stored balance may already include the hold.
        if (!reconcile || !actual) delta -= leg.amount
        return actual ? { status:actual.pending ? 'pending' : 'posted', actualId:actual.id, actualAmount:Number(actual.amount), plannedAmount:leg.amount / 100, variance:(Math.abs(cents(actual.amount))-Math.abs(leg.amount))/100 } : { status:'expected' }
      })
      remaining += delta
      return { id:plan.id, name:plan.name, delta:delta / 100, statuses }
    })
    balance += remaining
    projection.set(date, { ...point, bal:balance / 100, remainingDelta:remaining / 100, realization,
      ...(date === today ? { mode:reconcile ? 'reconciled' : 'planned', anchorEstimated:Boolean(options.anchorEstimated), openingBalance:opening / 100, availableOpeningBalance:availableOpening/100, newPendingDelta:newPendingDelta/100, cashReconciliationDelta:(anchor+pendingDelta-availableOpening-postedTodayDelta-newPendingDelta)/100, postedTodayDelta:postedTodayDelta/100, bankReconciliationDelta:(current-opening-postedTodayDelta)/100, availabilityDelta:(anchor-current)/100, openingSource, openingDate:yesterday, overdueDelta:0, overdue:[], currentBalance:current / 100, anchorBalance:anchor / 100,
        anchorKind:availableIds.size === accounts.length ? 'available' : availableIds.size ? 'mixed' : 'current',
        pendingActivity:bank.filter(actual => actual.pending).map(actual => ({ id:actual.id, date:actual.date, name:actual.name || actual.merchant_name || 'Pending transaction', accountName:accounts.find(account => account.id === accountMap[actual.accountId])?.name || 'Cash account', delta:-cents(actual.amount) / 100, applied:reconcile && ledgerIds.has(accountMap[actual.accountId]) && !availableIds.has(accountMap[actual.accountId]) })),
        pendingDelta:reconcile ? pendingDelta / 100 : 0,
        unresolvedPastCount:candidates.filter(candidate => candidate.date < today && !assigned.has(candidate.key)).length,
        ledgerComplete:ledgerIds.size === accounts.length,
        pendingExcluded:bank.filter(actual => actual.pending && !ledgerIds.has(accountMap[actual.accountId])).length,
        unmatchedCount:realization.filter(row => row.statuses.some(status => status.status === 'expected')).length } : {}) })
  }
  const result = applyBudgetAllowances(projection,{accounts,scheduled:transactions,actuals,budget:options.budget,today,reconcile})
  const adjustments = new Map()
  for (const account of accounts) {
    const overrides = options.projectedClosingBalances?.[account.id] || {}
    if (!Object.entries(overrides).some(([date,row]) => date > today && row?.source === 'user-projected' && Number.isFinite(row.amount))) continue
    const single = buildOutstandingCashForecast([account], transactions.filter(tx=>tx.acct===account.id || tx.transferTo===account.id), actuals, {...options,projectedClosingBalances:null})
    let offset = 0
    for (const [date, point] of single) {
      if (date <= today) continue
      const row = overrides[date]
      if (row?.source === 'user-projected' && Number.isFinite(row.amount)) offset = cents(row.amount) - cents(point.bal)
      const previous = adjustments.get(date) || {offset:0,accounts:[]}
      adjustments.set(date,{offset:previous.offset+offset,accounts:[...previous.accounts,...(row?.source==='user-projected'?[account.id]:[])]})
    }
  }
  for (const [date, adjustment] of adjustments) {
    const point=result.get(date)
    if (point) result.set(date,{...point,bal:(cents(point.bal)+adjustment.offset)/100,...(Number.isFinite(point.balanceAfterBudgetReserve)?{balanceAfterBudgetReserve:(cents(point.balanceAfterBudgetReserve)+adjustment.offset)/100}:{}),projectionAdjustment:adjustment.offset/100,isOverridden:adjustment.accounts.length>0,overriddenAccounts:adjustment.accounts})
  }
  return result
}
