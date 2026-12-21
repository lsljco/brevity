import {budgetActivity} from './budgetActivity.js'
import AnnualBudget from './AnnualBudget.jsx'
import BudgetPlanGrid from './BudgetPlanGrid.jsx'
import MeetingBudgetActual from './MeetingBudgetActual.jsx'
import {getHouseholdDateKey} from './financeTime.js'
import CategoryBudgetSummary from './CategoryBudgetSummary.jsx'
import BudgetCoverage from './BudgetCoverage.jsx'
import {hasBudgetActualsSnapshot} from './budgetCoverage.js'
import './SpendingReview.css'
import {useState,useEffect,useMemo} from 'react'
import FinanceExport from './FinanceExport.jsx'
import {recordsSection} from './financeExportData.js'
import {fmtMoney} from './projection.js'
import {consolidateBudgetLines,allocateBudgetActuals,budgetTargetForLine,buildBudgetBreakdown,buildBudgetCategoryLines,buildLegacyBudgetOwners,budgetBreakdownTotal} from './budgetBreakdown.js'
import {calculateTransactionAmountForMonth} from './monthlyCashFlow.js'
import {SHARED_STATE_EVENT} from '../household/sharedState.js'
import {getHouseholdCalendarDate} from './financeTime.js'
import {buildUniquePlaidAccountMap} from './calendarSemantics.js'
const BUDGET_LS_KEY = 'lslj_budget_v1'
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function loadBudget() {
  try { return JSON.parse(localStorage.getItem(BUDGET_LS_KEY)) || {} } catch { return {} }
}

export default function BudgetView({ accountingCategories, vendorOrder='', freshnessMessage='', freshnessStatus='unknown', unmappedActuals=[], includesUnmapped=false, allAccountMap={}, onReviewAccounts, data, plaidActuals = [], rawActuals=plaidActuals, legacyAccountId = '', initialMonth, onOpenTransactions, onOpenRecurring, onReviewBudgetChange, onReview, readOnly = false }) {
  plaidActuals=useMemo(()=>budgetActivity(plaidActuals),[plaidActuals])
  rawActuals=useMemo(()=>budgetActivity(rawActuals),[rawActuals])
  const hasActualsSnapshot = hasBudgetActualsSnapshot(rawActuals, freshnessStatus)
  const [budget, setBudget] = useState(loadBudget)
  const [expanded, setExpanded] = useState({ Income: true })
  const [mode, setMode] = useState(initialMonth?'monthly-view':'year') // 'monthly-view' | 'plan'
  const initialBudgetDate = /^\d{4}-\d{2}$/.test(String(initialMonth || ''))
    ? new Date(Number(initialMonth.slice(0, 4)), Number(initialMonth.slice(5, 7)) - 1, 1)
    : getHouseholdCalendarDate()
  const [selMonth, setSelMonth] = useState(initialBudgetDate.getMonth())
  const [selYear, setSelYear] = useState(initialBudgetDate.getFullYear())
  useEffect(() => {
    const refreshBudget = event => {
      const key = event?.detail?.key || event?.key
      if (!key || key === BUDGET_LS_KEY) setBudget(loadBudget())
    }
    window.addEventListener(SHARED_STATE_EVENT, refreshBudget)
    window.addEventListener('storage', refreshBudget)
    return () => {
      window.removeEventListener(SHARED_STATE_EVENT, refreshBudget)
      window.removeEventListener('storage', refreshBudget)
    }
  }, [])

  const legacyYear = getHouseholdCalendarDate().getFullYear()
  const budgetAccountIds = useMemo(() => new Set(data.accounts.map(account => String(account.id))), [data.accounts])
  const BUDGET_CATS = useMemo(
    () => buildBudgetCategoryLines(data.transactions, budget, { accountIds:budgetAccountIds, vendorOrder }),
    [data.transactions, budget, budgetAccountIds,vendorOrder],
  )
  const budgetLines = useMemo(() => Object.values(BUDGET_CATS).flat(), [BUDGET_CATS])
  const legacyOwners = useMemo(() => buildLegacyBudgetOwners(budgetLines), [budgetLines])

  const monthKey = `${selYear}-${String(selMonth + 1).padStart(2, '0')}`
  const changeBudgetMonth = value => {
    const [year, month] = value.split('-').map(Number)
    setSelYear(year)
    setSelMonth(month - 1)
  }
  const monthFrom = `${monthKey}-01`
  const monthTo = `${monthKey}-${String(new Date(selYear, selMonth + 1, 0).getDate()).padStart(2, '0')}`
  const unmappedMonthCount = unmappedActuals.filter(tx => String(tx.date || '').startsWith(monthKey) && !tx.pending).length
  const selectedMonthActuals = useMemo(
    () => plaidActuals.filter(tx => String(tx.date || '').startsWith(monthKey)),
    [plaidActuals, monthKey],
  )
  const actualAllocation = useMemo(() => allocateBudgetActuals(selectedMonthActuals, budgetLines, buildUniquePlaidAccountMap(data.accounts)), [selectedMonthActuals, budgetLines, data.accounts])
  const syncedActualsByCategory = actualAllocation.byCategory
  const DISPLAY_BUDGET_CATS = useMemo(() => {
    const result = { ...BUDGET_CATS }
    for(const entry of Object.values(budget.categoryLimits||{})){if(entry.month===monthKey&&budgetAccountIds.has(entry.accountId)&&!result[entry.category])result[entry.category]=[]}
    Object.keys(syncedActualsByCategory).forEach(category => {
      if (!result[category]) result[category] = []
    })
    return result
  }, [BUDGET_CATS, syncedActualsByCategory,budget,monthKey,budgetAccountIds])

  // Reviewed targets take precedence; schedules supply the default.
  const getBudgeted = (line, month = selMonth, year = selYear) => {
    const planVal = budgetTargetForLine({ budget, line, year, month, legacyYear, legacyAccountId, legacyOwners })
    if (planVal !== undefined && planVal !== null && planVal !== '') return Number(planVal) || 0
    const monthDate = new Date(year, month, 1)
    return line.transactions.reduce((total, transaction) => total + calculateTransactionAmountForMonth(transaction, monthDate), 0)
  }

  if(mode==='year')return <AnnualBudget transactionFreshnessStatus={freshnessStatus} accountingCategories={accountingCategories} month={selMonth} year={selYear} onYear={setSelYear} accounts={data.accounts} scheduled={data.transactions} actuals={plaidActuals} budget={budget} legacyYear={legacyYear} legacyAccountId={legacyAccountId} onPlan={()=>setMode('plan')} onActual={month=>{if(Number.isInteger(month))setSelMonth(month);setMode('monthly-view')}}/>
  const catBudgeted = cat => data.accounts.reduce((sum,account)=>{const explicit=Object.values(budget.categoryLimits||{}).find(e=>e.accountId===account.id&&e.month===monthKey&&e.category===cat);return sum+(explicit?explicit.amount:(BUDGET_CATS[cat]||[]).filter(l=>l.accountId===account.id).reduce((s,l)=>s+getBudgeted(l),0))},0)
  const lineActual = line => actualAllocation.byLine[line.id] || 0
  const catActual = cat => syncedActualsByCategory[cat] || 0

  const totalBudget  = Object.keys(DISPLAY_BUDGET_CATS).filter(c => c !== 'Income').reduce((s, c) => s + catBudgeted(c), 0)
  const totalActual  = Object.entries(syncedActualsByCategory).filter(([category]) => category !== 'Income').reduce((sum, [, amount]) => sum + amount, 0)
  const totalIncomeBudget = catBudgeted('Income')
  const totalIncomeActual = catActual('Income')
  const openBudgetBreakdown = (direction) => {
    const month = new Date(selYear, selMonth, 1)
    const breakdownLines = buildBudgetBreakdown({ transactions:data.transactions, budget, month, direction, legacyYear, legacyAccountId, accountIds:budgetAccountIds, useTargets:true })
    onOpenRecurring?.({
      direction,
      budgetLines:breakdownLines,
      budgetMonth: monthKey,
      budgetPeriodLabel: `${MONTHS[selMonth]} ${selYear}`,
      budgetTotal: budgetBreakdownTotal(breakdownLines),
      label: `${direction === 'income' ? 'Budgeted income' : 'Budgeted expenses'} · ${MONTHS[selMonth]} ${selYear}`,
    })
  }

  const consolidated = cat => consolidateBudgetLines(BUDGET_CATS[cat]||[],getBudgeted,lineActual)
  const exportRows=Object.keys(DISPLAY_BUDGET_CATS).flatMap(cat=>[
    ...consolidated(cat).map(row=>({group:cat,category:row.name,direction:cat==='Income'?'Income':'Expense',budget:row.budget,actual:row.actual,variance:row.budget-row.actual})),
    ...(actualAllocation.unallocatedByCategory[cat]?[{group:cat,category:'Unallocated bank activity',direction:cat==='Income'?'Income':'Expense',budget:0,actual:actualAllocation.unallocatedByCategory[cat],variance:-actualAllocation.unallocatedByCategory[cat]}]:[])
  ])
  if (mode === 'monthly-view') {
    const expenseCats = Object.entries(DISPLAY_BUDGET_CATS)
    return (
      <div>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600, fontFamily: 'var(--font-serif)', color: 'var(--white)' }}>Monthly Budget</h2>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>Compare your plan with amounts that have posted to the bank.</p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="annual-return" onClick={()=>setMode('year')}>Household Budget</button>
            {/* Month nav */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, padding: '4px 12px' }}>
              <button aria-label="Previous budget month" onClick={() => { const d = new Date(selYear, selMonth - 1); setSelMonth(d.getMonth()); setSelYear(d.getFullYear()) }}
                style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 16, padding: '0 4px' }}>‹</button>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--white)', minWidth: 100, textAlign: 'center' }}>
                {MONTHS[selMonth]} {selYear}
              </span>
              <button aria-label="Next budget month" onClick={() => { const d = new Date(selYear, selMonth + 1); setSelMonth(d.getMonth()); setSelYear(d.getFullYear()) }}
                style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 16, padding: '0 4px' }}>›</button>
            </div>
            <button onClick={() => setMode('plan')}
              style={{ padding: '8px 16px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.10)', background: 'transparent', color: 'var(--muted)', fontSize: 12, fontWeight: 500, cursor: 'pointer', fontFamily: 'var(--font)' }}>
              Edit monthly targets →
            </button>
          </div>
        </div>

        <MeetingBudgetActual budgetMonth={monthKey} onBudgetMonthChange={changeBudgetMonth} data={{accountingCategories,accounts:data.accounts,scheduled:data.transactions,actuals:plaidActuals,budget,budgetLegacyYear:legacyYear,budgetLegacyAccountId:legacyAccountId,transactionFreshnessStatus:freshnessStatus}} asOf={getHouseholdDateKey()} readOnly={readOnly}/><CategoryBudgetSummary accounts={data.accounts} scheduled={data.transactions} actuals={plaidActuals} budget={budget} month={monthKey} legacyYear={legacyYear} legacyAccountId={legacyAccountId} onReview={onReview} readOnly={readOnly} actualsAvailable={hasActualsSnapshot}/>
        {!hasActualsSnapshot ? <section className="budget-coverage" role="status" aria-label="Budget actuals unavailable">
          <h3>Actual spending is unavailable</h3>
          <p>{freshnessMessage || 'No verified bank transaction snapshot is available.'}</p>
          <p>Missing bank history is not zero spending. Actuals, remaining budget and spending percentages will appear when transaction history is available. Use Edit monthly targets to see and change the plan.</p>
          {onReviewAccounts && <button type="button" onClick={onReviewAccounts}>Review account links</button>}
        </section> : <>
        <FinanceExport report={{title:`Budget ${monthKey}`,notes:[`${monthFrom} through ${monthTo}`,`Accounts: ${data.accounts.map(a=>a.name).join(', ')}`,freshnessMessage,'Actuals include posted activity only. Variance = Budget minus Actual.'],sections:[recordsSection('Consolidated categories',exportRows,['group','category','direction','budget','actual','variance']),recordsSection('Group totals',Object.keys(DISPLAY_BUDGET_CATS).map(cat=>({group:cat,budget:catBudgeted(cat),actual:catActual(cat)})))]}} />
        <BudgetCoverage rawActuals={rawActuals} includedActuals={plaidActuals} accountMap={allAccountMap} accounts={data.accounts} month={monthKey} includeUnmapped={includesUnmapped} totalActual={totalActual} onReviewAccounts={onReviewAccounts}/>
        {/* Summary cards */}
        <div className="finance-budget-summary" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 28 }}>
          {[
            { label: 'Income Budgeted',  val: totalIncomeBudget, color: 'var(--gold)' },
            { label: 'Income Actual',    val: totalIncomeActual, color: 'var(--income-color)' },
            { label: 'Expenses Budgeted', val: totalBudget,      color: 'var(--muted)' },
            { label: 'Expenses Actual',   val: totalActual,      color: totalActual > totalBudget ? 'var(--expense-color)' : 'var(--income-color)' },
          ].map(({ label, val, color }) => {
            const actual = label.endsWith('Actual')
            const direction = label.startsWith('Income') ? 'income' : 'expense'
            const open = actual
              ? () => onOpenTransactions?.({ direction, postedOnly:true, dateFrom: monthFrom, dateTo: monthTo, budgetMonth: monthKey, label: `${label} · ${MONTHS[selMonth]} ${selYear}` })
              : () => openBudgetBreakdown(direction)
            return <div key={label} role="button" tabIndex={0} title={actual?'Open matching transactions':'Open budget lines'} onClick={open} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') open?.() }} style={{ background: 'rgba(28,34,43,0.35)', border: '1px solid rgba(197,164,109,0.24)', borderRadius: 14, padding: '16px 20px', backdropFilter: 'blur(20px)', cursor: 'pointer' }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>{label}</div>
              <div style={{ fontSize: 24, fontWeight: 300, fontFamily: 'var(--font-serif)', color }}>{fmtMoney(val)}</div>
            </div>
          })}
        </div>

        <p role="status" style={{fontSize:12,color:'var(--muted)',lineHeight:1.6}}>{freshnessMessage}</p>
        {unmappedMonthCount > 0 && <p role="status" style={{fontSize:12,color:'var(--gold)',lineHeight:1.6}}>{unmappedMonthCount} posted bank entries this month have no confirmed account mapping. {includesUnmapped ? 'All includes their non-transfer activity in these totals.' : 'They are excluded from this account selection; choose All to include their non-transfer activity.'} Review Finance → Accounts to map sources by their bank IDs.</p>}
        <p style={{fontSize:12,color:'var(--muted)',lineHeight:1.6}}>Actuals include all posted non-transfer bank activity for the selected accounts and month. Income Actual includes credits, refunds, and uncategorized deposits. Pending activity and account transfers are excluded. Bank activity without a reviewed link to a scheduled record remains included in actual totals.</p>

        {/* Overall expense progress */}
        {totalBudget > 0 && (
          <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 14, padding: '16px 20px', marginBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--muted)' }}>Total Expense Budget Used</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: totalActual > totalBudget ? 'var(--expense-color)' : 'var(--income-color)' }}>
                {totalBudget > 0 ? Math.round((totalActual / totalBudget) * 100) : 0}%
              </span>
            </div>
            <div style={{ height: 8, background: 'rgba(255,255,255,0.08)', borderRadius: 99, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${Math.min((totalActual / totalBudget) * 100, 100)}%`, background: totalActual > totalBudget ? 'var(--expense-color)' : 'var(--gold)', borderRadius: 99, transition: 'width 0.4s' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 11, color: 'var(--muted)' }}>
              <span>{fmtMoney(totalActual)} spent</span>
              <span>{fmtMoney(Math.max(totalBudget - totalActual, 0))} remaining</span>
            </div>
          </div>
        )}

        {/* Category rows */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {expenseCats.map(([cat, lines]) => {
            const budgeted = catBudgeted(cat)
            const actual   = catActual(cat)
            const pct      = budgeted > 0 ? Math.min((actual / budgeted) * 100, 100) : actual > 0 ? 100 : 0
            const over     = cat!=='Uncategorized' && actual > budgeted
            const unallocated = actualAllocation.unallocatedByCategory[cat] || 0
            const isOpen   = expanded[cat] !== false
            return (
              <div key={cat} style={{ background: 'rgba(255,255,255,0.04)', border: `1px solid ${over ? 'rgba(248,113,113,0.25)' : 'rgba(255,255,255,0.07)'}`, borderRadius: 14, overflow: 'hidden' }}>
                {/* Category header */}
                <div className="finance-budget-category-header" onClick={() => setExpanded(p => ({ ...p, [cat]: !isOpen }))}
                  style={{ padding: '14px 20px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <i className={`ti ${isOpen ? 'ti-chevron-down' : 'ti-chevron-right'}`} style={{ fontSize: 11, color: 'var(--muted)', flexShrink: 0 }} />
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--white)', flex: 1 }}>{cat}</span>
                  <div className="finance-budget-category-metrics" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div style={{ width: 120, height: 5, background: 'rgba(255,255,255,0.08)', borderRadius: 99, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: over ? 'var(--expense-color)' : pct > 80 ? '#fbbf24' : 'var(--gold)', borderRadius: 99, transition: 'width 0.4s' }} />
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: over ? 'var(--expense-color)' : 'var(--muted)', minWidth: 60, textAlign: 'right' }}>{cat==='Uncategorized'?'Needs category':budgeted > 0 ? `${Math.round(pct)}%` : actual > 0 ? 'Unbudgeted' : '—'}</span>
                    <span style={{ fontSize: 12, color: 'var(--muted)', minWidth: 80, textAlign: 'right' }}>Actual {fmtMoney(actual)} / Budget {fmtMoney(budgeted)}</span>
                  </div>
                </div>
                {/* Line items */}
                {isOpen && (
                  <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    {consolidated(cat).map(line => {
                      const b = line.budget
                      const a = line.actual
                      const p = b > 0 ? Math.min((a / b) * 100, 100) : 0
                      const ov = a > b && b > 0
                      return (
                        <div className="finance-budget-line" key={line.name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 20px 10px 40px', borderTop: '1px solid rgba(255,255,255,0.03)' }}>
                          <span className="finance-budget-line-name" style={{ fontSize: 12, color: 'var(--muted)', flex: 1 }}>{line.name}</span>
                          <div className="finance-budget-line-meter" style={{ width: 80, height: 4, background: 'rgba(255,255,255,0.07)', borderRadius: 99, overflow: 'hidden', flexShrink: 0 }}>
                            <div style={{ height: '100%', width: `${p}%`, background: ov ? 'var(--expense-color)' : p > 80 ? '#fbbf24' : 'var(--gold)', borderRadius: 99 }} />
                          </div>
                          <span className="finance-budget-line-percent" style={{ fontSize: 11, color: 'var(--muted)', minWidth: 32, textAlign: 'right' }}>{Math.round(p)}%</span>
                          <div
                            className="finance-budget-line-actual"
                            data-label="Actual"
                            title="Calculated from posted bank activity; pending transactions are excluded"
                            style={{ width: 80, textAlign: 'right', fontSize: 12, padding: '3px 8px', borderRadius: 6,
                              color: a ? (ov ? 'var(--expense-color)' : 'var(--white)') : 'rgba(255,255,255,0.2)',
                              border: '1px solid transparent' }}>
                            {fmtMoney(a)}
                          </div>
                          <span className="finance-budget-line-budget" data-label="Budget" style={{ fontSize: 12, color: 'var(--muted)', minWidth: 80, textAlign: 'right' }}>{fmtMoney(b)}</span>
                        </div>
                      )
                    })}
                    {unallocated > 0 && (
                      <div className="finance-budget-line" style={{ display:'flex', alignItems:'center', gap:12, padding:'10px 20px 10px 40px', borderTop:'1px solid rgba(255,255,255,0.03)' }}>
                        <span className="finance-budget-line-name" style={{ fontSize:12, color:'var(--gold)', flex:1 }}>Unallocated bank activity <small style={{ display:'block', color:'var(--muted)', marginTop:2 }}>Included in actual totals; no reviewed link to a scheduled record.</small></span>
                        <span className="finance-budget-line-meter" style={{ width:80 }} />
                        <span className="finance-budget-line-percent" style={{ minWidth:32 }} />
                        <span className="finance-budget-line-actual" data-label="Actual" title="Actual transactions that do not map uniquely to one budget line" style={{ width:80, textAlign:'right', fontSize:12, color:'var(--white)' }}>{fmtMoney(unallocated)}</span>
                        <span className="finance-budget-line-budget" data-label="Budget" style={{ minWidth:80, textAlign:'right', fontSize:12, color:'var(--muted)' }}>—</span>
                      </div>
                    )}
                    <div className="finance-budget-category-total" style={{ display: 'flex', padding: '8px 20px 10px 40px', borderTop: '1px solid rgba(255,255,255,0.05)', gap: 12 }}>
                      <span className="finance-budget-category-total-label" style={{ flex: 1, fontSize: 11, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Category Total</span>
                      <span className="finance-budget-category-total-actual" style={{ fontSize: 12, fontWeight: 700, color: over ? 'var(--expense-color)' : 'var(--income-color)', minWidth: 80, textAlign: 'right' }}>{fmtMoney(actual)}</span>
                      <span className="finance-budget-category-total-budget" style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', minWidth: 80, textAlign: 'right' }}>{fmtMoney(budgeted)}</span>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <p style={{ marginTop: 12, fontSize: 11, color: 'var(--muted)' }}>{readOnly ? 'Posted actual and budget amounts are visible here; the household administrator manages corrections and targets.' : 'Actuals are calculated from posted bank activity and cannot be overwritten manually · pending transactions are excluded · budgeted amounts use reviewed targets or scheduled occurrences · use Edit monthly targets for reviewed target changes'}</p>
        </>}
      </div>
    )
  }

  return <BudgetPlanGrid data={{accountingCategories,accounts:data.accounts,scheduled:data.transactions,actuals:plaidActuals,budget,budgetLegacyYear:legacyYear,budgetLegacyAccountId:legacyAccountId,transactionFreshnessStatus:freshnessStatus}} year={selYear} onYear={setSelYear} onHousehold={()=>setMode('year')} onActual={()=>setMode('monthly-view')} onReviewBudgetChange={onReviewBudgetChange} onReview={onReview} readOnly={readOnly}/>
}
