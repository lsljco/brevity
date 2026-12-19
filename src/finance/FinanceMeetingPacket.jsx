import FinanceDisclosure from './FinanceDisclosure.jsx'
import MetricDrilldown from './MetricDrilldown.jsx'
import {meetingMetricDetails} from './meetingMetricDetails.js'
import SortableFinancialTable from './SortableFinancialTable.jsx'
import MeetingBudgetActual from './MeetingBudgetActual.jsx'
import HouseholdCashControls from './HouseholdCashControls.jsx'
import FinanceExport from './FinanceExport.jsx'
import {meetingBrief,meetingBriefReport,briefMoney} from './meetingBrief.js'
import SpendingAccountabilityPanel from './SpendingAccountabilityPanel.jsx'
import {useEffect, useMemo, useState} from 'react'
import {buildMeetingPacket, meetingPacketText} from './meetingPackets.js'
import './FinanceMeetingPacket.css'
import FinancePacketIntelligence,{usePacketIntelligence} from './FinancePacketIntelligence.jsx'

const money=v=>v==null?'Unavailable':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(v)
function Table({caption,headers,rows,empty='No records available for this selection.'}){
  return <div className="fm-packet-table"><SortableFinancialTable><caption>{caption}</caption><thead><tr>{headers.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.length?rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>):<tr><td colSpan={headers.length}>{empty}</td></tr>}</tbody></SortableFinancialTable></div>
}
export default function FinanceMeetingPacket({cadence,data={},actions=[],edits={},onEdit,onProposeAction,onArchive,readOnly=false,editReadOnly=readOnly,recording=false,commitments=null}){
  const [mode,setMode]=useState('previous'),[now,setNow]=useState(()=>new Date()),[busy,setBusy]=useState(false),[error,setError]=useState(''),[detail,setDetail]=useState(null)
  useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),60000);return()=>clearInterval(timer)},[])
  const source=useMemo(()=>{
    let pairedBalanceHistory=[]
    try{pairedBalanceHistory=JSON.parse(localStorage.getItem('brevity_shared_state_meta_v1')||'{}').plaid_actuals_cache?.plaidBalanceHistory||[]}catch{/* Missing evidence remains unverified. */}
    return buildMeetingPacket({...data,pairedBalanceHistory,cadence,mode,now,actions})
  },[data,cadence,mode,now,actions])
  const {packet,analysisNotice}=usePacketIntelligence(source,edits)
  const brief=meetingBrief(packet)
  useEffect(()=>setDetail(null),[cadence,mode])
  const week=packet.week
  const outlook=week?[
    ['Due this week',week.total,week.from+' to '+week.to+' · '+week.due.length+' remaining'],
    ['Lowest balance · next 7 days',week.low?.balance,week.low?'Projected close on '+week.low.date:'Cash balance unavailable']
  ]:[]
  const selectedMetric=[...brief.metrics,...outlook].find(([label])=>label===detail)
  const reveal=label=>{const node=[...document.querySelectorAll('.fm-packet details')].find(x=>x.querySelector('summary')?.textContent===label);if(node){node.open=true;node.scrollIntoView({behavior:'smooth',block:'start'})}}
  const archive=async()=>{setBusy(true);setError('');try{await onArchive(packet)}catch(e){setError(e.message||'Could not prepare the packet for review.')}finally{setBusy(false)}}
  const download=()=>{
    const blob=new Blob([meetingPacketText(packet)],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),anchor=document.createElement('a')
    anchor.href=url;anchor.download=`Jenkins-Seay-${cadence}-${packet.period.from}-${packet.period.to}.txt`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <section className="fm-packet fm-packet--brief" aria-label="Prepared FIN-001 meeting packet">
    <div className="fm-brief-toolbar"><h2>{packet.label} meeting packet</h2><label>Report period<select aria-label="Report period" value={mode} onChange={e=>setMode(e.target.value)} disabled={busy||recording}><option value="previous">Last completed period</option><option value="current">Current period to date</option></select></label><details className="fm-export-menu"><summary>Export</summary><FinanceExport embedded report={meetingBriefReport(packet)}/><button type="button" onClick={download}>Download packet</button>{!readOnly&&<button type="button" onClick={archive} disabled={busy||recording}>{busy?'Preparing review…':'Review & archive packet'}</button>}</details></div>
    <div className="fm-brief-period">{packet.period.from} — {packet.period.to} · {packet.duration} · Draft</div>
    <div className="fm-packet-summary">{brief.metrics.map(([label,value,note,type])=><button type="button" className="fm-summary-metric" key={label} aria-label={`View ${label} records`} onClick={()=>setDetail(label)}><span>{label}</span><strong className={value==null?'fm-metric-unavailable':undefined}>{type==='count'?value:briefMoney(value)}</strong><small>{note}</small></button>)}</div>
    <div className="fm-packet-summary" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 240px),1fr))'}}>{outlook.map(([label,value,note])=>
      <button type="button" className="fm-summary-metric" key={label} aria-label={`View ${label} records`} onClick={()=>setDetail(label)}>
        <span>{label}</span><strong>{value==null?'Unavailable':value.toLocaleString('en-US',{style:'currency',currency:'USD'})}</strong><small>{note}</small>
      </button>)}</div>
    <MetricDrilldown node={selectedMetric?meetingMetricDetails(packet,...selectedMetric.slice(0,2),selectedMetric[3]):null} onClose={()=>setDetail(null)}/>

    <div className="fm-brief-agenda" aria-label="Meeting agenda">{brief.agenda.map(([title,minutes],i)=><div key={title}><b>0{i+1}</b><span>{title}</span><small>{minutes} min</small></div>)}</div>
    <div className="fm-brief-columns"><section className="fm-brief-panel"><header><h2>{brief.table.title}</h2><button type="button" onClick={()=>reveal(brief.table.detail)}>View detail</button></header><Table caption={brief.table.title} headers={brief.table.headers} rows={brief.table.rows}/><p className="fm-brief-focus">{brief.focus}</p></section><section className="fm-brief-panel"><h2>{cadence==='daily'?'Things to resolve':cadence==='yearly'?'Decisions for the coming year':'Decisions for this meeting'}</h2>{brief.decisions.length?brief.decisions.map((a,i)=><article className="fm-brief-decision" key={a.id||i}><b>0{i+1}</b><div><p>{a.text}</p><small>{a.owner||'Owner needed'} · {a.due||'Set deadline'}</small>{!readOnly&&<button type="button" disabled={busy||recording||packet.openActions.some(x=>x.text===a.text)} onClick={async()=>{setBusy(true);setError('');try{await onProposeAction(a)}catch(e){setError(e.message)}finally{setBusy(false)}}}>{packet.openActions.some(x=>x.text===a.text)?'In commitments':'Review commitment'}</button>}</div></article>):<p>No suggested decisions. Add a commitment below when the family agrees an action.</p>}<small>Suggestions remain proposals until reviewed.</small></section></div>
    {commitments}
    <FinanceDisclosure label="View budget versus actual spending">
      <MeetingBudgetActual data={data} asOf={packet.asOf} readOnly={editReadOnly||recording}/>
    </FinanceDisclosure>
    <details><summary>Bank checks & report notes</summary><p className="fm-packet-source">Balance check: {packet.sources.balanceCheckedAt||'time unavailable'} ({packet.sources.balanceDataStatus}). Transaction check: {packet.sources.transactionCheckedAt||'time unavailable'} ({packet.sources.transactionFreshnessStatus}).</p><ul>{packet.warnings.map(w=><li key={w}>{w}</li>)}</ul></details>
    {error&&<p role="alert" className="fm-edit-error">{error}</p>}
    {packet.adjustments.length>0&&<p className="fm-packet-source" role="status"><strong>Household-adjusted report.</strong> {packet.adjustments.length} saved adjustments affect this view. Review original and reported values in the adjustment history below.</p>}
    <FinanceDisclosure label="Review cash limits and spending guidance">
      <HouseholdCashControls model={packet.cashControls} onProposeAction={readOnly?undefined:onProposeAction}/>
    </FinanceDisclosure>
    {packet.spending && <FinanceDisclosure label="Review spending exceptions"><SpendingAccountabilityPanel model={packet.spending} onProposeAction={readOnly?undefined:onProposeAction}/></FinanceDisclosure>}
    <details><summary>Brevity analysis & report adjustments</summary><FinancePacketIntelligence packet={packet} onEdit={onEdit} onProposeAction={onProposeAction} readOnly={editReadOnly} notice={analysisNotice}/></details>
    <details><summary>Meeting preparation and expected outcomes</summary><ol>{packet.agenda.map(a=><li key={a.title}>{a.title} <strong>({a.minutes}m)</strong></li>)}</ol><h3>Required inputs</h3><ul>{packet.inputs.map(i=><li key={i}>{i}</li>)}</ul><h3>Deliverables</h3><ul>{packet.deliverables.map(i=><li key={i}>{i}</li>)}</ul><p>Led by CFO Larry Jenkins. COO Terica Seay co-leads weekly governance. CEO Lorenzo Seay, COO and CFO attend. Schedule Weekly, Monthly, Quarterly and Annual reviews on the joint calendar.</p></details>
    <details><summary>Cash position, posted activity and pending transactions</summary><p>Prior-day retained observations: {packet.priorDayObservations.length}. Intraday observations do not establish opening or closing balances; obtain statement evidence when unavailable.</p><Table caption="Prior-day observed balances" headers={['Household date','Observed at','Balances']} rows={packet.priorDayObservations.map(h=>[h.date,h.capturedAt,Object.entries(h.balances).map(([id,v])=>`${data.accounts?.find(a=>a.plaidAccountId===id)?.name||'Linked account'}: ${money(v)}`).join('; ')])}/><Table caption="Posted period activity (USD)" headers={['Recognized income','Other inflows','Expenses','Net']} rows={[[money(packet.posted?.income),money(packet.posted?.otherInflows),money(packet.posted?.expenses),money(packet.posted?.net)]]}/><p>Pending activity as of today is separate from posted results. Bank-signed amounts: positive = charge, negative = credit.</p><Table caption="Pending transactions (USD)" headers={['Date','Item','Bank-signed amount']} rows={packet.pendingItems.map(t=>[t.date,t.title,money(t.amount)])} empty={source.pending?'No pending rows in the retained linked records.':'Pending activity unavailable; verify account links and bank sync.'}/></details>
    <details><summary>Spending trends, budget variance and comparisons</summary><p>Full monthly targets for the months touched by the report; no daily or weekly proration. Remaining target compares posted expenses only. Missing approved targets stay unavailable. Brevity supplies a separate planning baseline from saved schedules automatically.</p><Table caption="Category budget versus posted expenses (USD)" headers={['Category','Target','Automatic plan baseline','Posted expense','Remaining target']} rows={packet.categoryBudget.map(r=>[r.category,money(r.budget),money(r.planningBaseline),money(r.posted),money(r.remaining)])}/><Table caption="Month-by-month posted activity within report period (USD)" headers={['Month','Income','Other inflows','Expenses','Net']} rows={packet.monthly.map(m=>[m.month,money(m.income),money(m.otherInflows),money(m.expenses),money(m.net)])}/></details>
    <details><summary>Standing payables and forecasted obligations</summary><p>{packet.horizon.from} through {packet.horizon.to}. Projected items require payment confirmation. Pending charges and scheduled obligations may overlap; these are not added together. Internal transfers are excluded from income and expense reporting.</p><Table caption="Scheduled obligations (USD)" headers={['Due','Obligation','Amount','Owner','Status']} rows={packet.payables.map(p=>[p.date,p.title,money(p.amount),p.owner,p.status])}/></details>
    <details><summary>Credit card summary and budget milestones</summary><Table caption="Selected credit accounts (USD)" headers={['Card','Balance','Limit','Utilization']} rows={packet.creditCards.map(c=>[c.name,money(c.balance),money(c.limit),c.utilization!=null?`${(c.utilization*100).toFixed(1)}%`:'Unavailable'])}/><p>Confirm payoff targets, monthly progress, insurance, investments and reserve coverage in the review. Reserve minimum: one month of core operating obligations.</p><Table caption="Following-year budget governance" headers={['Deliverable','Deadline','Owner','Evidence']} rows={packet.budgetMilestones.map(m=>[m.title,m.due,m.owner,m.status])}/><p>Q3 submission is due September 30 for the calendar year; finalize and approve by October 31. The annual review confirms the approval record.</p></details>
    <details><summary>Action accountability and report archive</summary><Table caption="Open commitments carried forward from the shared register" headers={['Commitment','Owner','Deadline','Status']} rows={packet.openActions.map(a=>[a.text,a.owner||'Owner required',a.due||'Deadline required',a.overdue?'Overdue':a.status||'Open'])}/><p>Edit commitments in Decisions & Assignments below. Review & archive opens Brevity’s existing Action Mode confirmation and saves this exact packet to Meeting History. This records a report snapshot; close certification and budget approval still require governing-member evidence.</p></details>
    <details><summary>Projected inflows</summary><p>Scheduled receipts for {packet.horizon.from} through {packet.horizon.to}. These are forecasts; receipt has not been confirmed.</p><Table caption="Expected income (USD)" headers={['Expected date','Source','Amount','Owner','Status']} rows={packet.projectedInflows.map(r=>[r.date,r.title,money(r.amount),r.owner,r.status])}/></details>
  </section>
}
