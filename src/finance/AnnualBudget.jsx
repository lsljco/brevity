import {Fragment,useMemo,useState} from 'react'
import {annualBudget} from './annualBudget.js'
import {getHouseholdDateKey} from './financeTime.js'
import FinanceExport from './FinanceExport.jsx'
import './AnnualBudget.css'

const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const withTotal=values=>[...values,values.reduce((sum,n)=>sum+n,0)]

export default function AnnualBudget({year,onYear,accounts,scheduled,actuals,budget,legacyYear,legacyAccountId,onActual,onPlan}){
  const [closed,setClosed]=useState({})
  const today=getHouseholdDateKey()
  const {sections,net}=useMemo(()=>annualBudget({accounts,scheduled,actuals,budget,budgetLegacyYear:legacyYear,budgetLegacyAccountId:legacyAccountId},year,today),[accounts,scheduled,actuals,budget,legacyYear,legacyAccountId,year,today])
  const title=year+' Household Budget'
  const report={title,sections:[{title:'Profit and Loss',columns:['Account',...months.map(m=>m+' '+year),'Total'].map(label=>({label})),
    rows:[...sections.flatMap(s=>[...s.rows.map(r=>[r.label,...withTotal(r.values).map(v=>v/100)]),['Total '+s.label,...withTotal(s.values).map(v=>v/100)]]),['Net income',...withTotal(net).map(v=>v/100)]]}]}
  function line(id,label,values,style,toggle=false){
    return <tr className={style} key={id}><th scope="row">{toggle?<button aria-expanded={!closed[id]} onClick={()=>setClosed(prev=>({...prev,[id]:!prev[id]}))}><span aria-hidden="true">{closed[id]?'▸':'▾'}</span> {label}</button>:label}</th>
      {withTotal(values).map((n,i)=><td key={i} className={n<0?'ab-negative':''}>{money.format(n/100)}</td>)}</tr>
  }
  return <section className="ab-panel" aria-label="Household budget">
    <div className="ab-head"><h2>{title}</h2>
      <button onClick={onPlan}>Plan Grid</button>
      <FinanceExport report={report}/>
      <button className="ab-primary" onClick={()=>onActual()}>View Budget vs. Actuals</button>
    </div>
    <div className="ab-meta"><div><small>Fiscal year</small><button aria-label="Previous budget year" disabled={year<=1000} onClick={()=>onYear(year-1)}>‹</button> Jan – Dec {year} <button aria-label="Next budget year" disabled={year>=9999} onClick={()=>onYear(year+1)}>›</button></div>
      <div><small>Budget period</small>Monthly</div>
      <div><small>Annual net income</small>{money.format(withTotal(net)[12]/100)}</div>
    </div>
    <div className="ab-label"><strong>Profit and Loss</strong><span>Choose a month to compare actuals.</span>
      <button onClick={()=>setClosed(Object.keys(closed).some(k=>closed[k])?{}:{income:true,expense:true})}>{Object.values(closed).some(Boolean)?'Expand all':'Collapse all'}</button>
    </div>
    <div tabIndex={0} className="ab-scroll" aria-label="Monthly budget by Accounting category"><table>
      <thead><tr><th scope="col">Account</th>{months.map((m,i)=><th scope="col" key={m}><button onClick={()=>onActual(i)}>{m} {year}</button></th>)}<th scope="col">Total</th></tr></thead>
      <tbody>{sections.map(s=><Fragment key={s.id}>
        {line(s.id,s.label,s.values,'ab-section',true)}
        {!closed[s.id]&&<>
          {!s.rows.length&&<tr><td colSpan={14}>No budgeted {s.label.toLowerCase()} for this year.</td></tr>}
          {s.groups.length?s.groups.map(g=><Fragment key={g.id}>
            {line(g.id,g.label,g.values,'ab-group',true)}
            {!closed[g.id]&&g.rows.map(r=>line(r.id,r.label,r.values,'ab-item'))}
          </Fragment>):s.rows.map(r=>line(r.id,r.label,r.values,'ab-item'))}
        </>}
      </Fragment>)}
      {line('net','Net income',net,'ab-net')}</tbody>
    </table></div>
  </section>
}
