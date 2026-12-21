import {useMemo,useState,useEffect,useRef,Fragment} from 'react'
import {annualBudget} from './annualBudget.js'
import {getHouseholdDateKey} from './financeTime.js'
import {categoryBudgetOperation} from './categoryBudgets.js'
import SortableFinancialTable from './SortableFinancialTable.jsx'
import FinanceExport from './FinanceExport.jsx'
import './AnnualBudget.css'

const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const total=values=>values.reduce((sum,n)=>sum+n,0)
const amount=n=>money.format(n/100)

export default function BudgetPlanGrid({data,year,onYear,onHousehold,onActual,onReviewBudgetChange,onReview,readOnly}){
 const today=getHouseholdDateKey()
 const {sections,net}=useMemo(()=>annualBudget(data,year,today),[data,year,today])
 const [period,setPeriod]=useState('monthly'),[detail,setDetail]=useState(null)
 const [edit,setEdit]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const detailRef=useRef(null)
 useEffect(()=>{setDetail(null);setEdit(null);setError('')},[year,period])
 useEffect(()=>{if(detail){detailRef.current?.focus();detailRef.current?.scrollIntoView({block:'nearest'})}},[detail])
 useEffect(()=>{if(readOnly)setEdit(null)},[readOnly])
 const row=detail&&sections.flatMap(s=>s.rows).find(r=>r.id===detail.id)
 const items=row?.items[detail?.month]||[]
 const report={title:'Budget Plan '+year,sections:[{title:'Annual plan by category',columns:['Category',...months,'Total'].map(label=>({label})),rows:[
  ...sections.flatMap(s=>[...s.rows.map(r=>[r.label,...r.values.map(n=>n/100),total(r.values)/100]),['Total '+s.label,...s.values.map(n=>n/100),total(s.values)/100]]),
  ['Net income',...net.map(n=>n/100),total(net)/100],
 ]}]}
 async function save(event,item){
  event.preventDefault()
  if(readOnly||busy||!edit)return
  const value=Number(edit.value)
  if(edit.value.trim()===''||!Number.isFinite(value)||value<0){setError('Enter a non-negative monthly target.');return}
  setBusy(true);setError('')
  try{
   if(item.categoryLimit){
    const limit=item.categoryLimit
    const operation=categoryBudgetOperation({...limit,amount:value})
    // Preserve the existing target identity, including legacy category aliases.
    operation.payload.category=limit.category
    await onReview({summary:'Update '+row.label+' budget',storageKey:'lslj_budget_v1',operations:[operation]})
   }else if(item.sourceLine){
    await onReviewBudgetChange({line:item.sourceLine,year,month:detail.month,value})
   }
   setEdit(null)
  }catch(e){setError(e.message||'Unable to open the budget review.')}
  finally{setBusy(false)}
 }
 function open(r,i){setDetail({id:r.id,month:i});setEdit(null);setError('')}
 function cells(values,items,row){
  return [...(period==='monthly'?values.map((n,i)=>({n,i})):[]),{n:total(values),i:12}].map(({n,i})=><td key={i} data-sort-value={n} className={n<0?'ab-negative':''}>
   {row&&i!==12&&items[i]!==null?<button type="button" className="ab-amount" aria-label={row.label+' '+months[i]+' '+year+' monthly target details'} onClick={()=>open(row,i)}>{amount(n)}</button>:i!==12&&items?.[i]===null?'—':amount(n)}
  </td>)
 }
 return <section className="ab-panel" aria-label="Budget plan">
  <div className="finance-budget-plan-header"><div className="ab-head"><h2>Budget Plan · {year}</h2></div><div className="finance-budget-plan-actions"><button onClick={onHousehold}>Household Budget</button><button onClick={onActual}>View Budget vs. Actuals</button><FinanceExport report={report}/></div></div>
  <div className="ab-meta"><div><small>Budget year</small><button aria-label="Previous budget year" onClick={()=>onYear(year-1)}>‹</button> {year} <button aria-label="Next budget year" onClick={()=>onYear(year+1)}>›</button></div>
   <div><button type="button" aria-pressed={period==='monthly'} onClick={()=>setPeriod('monthly')}>Monthly</button> <button type="button" aria-pressed={period==='annual'} onClick={()=>setPeriod('annual')}>Annual</button></div>
  </div>
  <div className="ab-label"><span>One row per Accounting category. Select a monthly amount to review its underlying targets.</span></div>
  {row&&<section ref={detailRef} tabIndex={-1} className="ab-panel" aria-label="Monthly budget target details">
   <div className="ab-head"><h3>{row.label} · {months[detail.month]} {year}</h3><button type="button" onClick={()=>{setDetail(null);setEdit(null)}}>Close details</button></div>
   <p>Total category target: <strong>{amount(row.values[detail.month])}</strong></p>
   {items.map((item,i)=><div key={item.sourceLine?.id||item.accountId+':'+i} style={{padding:'12px',borderTop:'1px solid rgba(255,255,255,.12)'}}>
    <strong>{item.name}</strong><div>{data.accounts.find(a=>String(a.id)===String(item.accountId))?.name||item.accountId} · {item.categoryLimit?'Category target':item.reviewed?'Reviewed target':item.count+' scheduled occurrences'} · {money.format(item.amount)}</div>
    {!readOnly&&(item.sourceLine&&onReviewBudgetChange||item.categoryLimit&&onReview)&&(edit?.index===i?<form onSubmit={e=>save(e,item)} style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',marginTop:8}}>
      <label>Monthly target <input type="number" min="0" step=".01" inputMode="decimal" required value={edit.value} onChange={e=>setEdit({index:i,value:e.target.value})} style={{fontSize:16,minHeight:44,maxWidth:140}}/></label><button disabled={busy} type="submit">Review change</button><button disabled={busy} type="button" onClick={()=>setEdit(null)}>Cancel</button>
    </form>:<button type="button" onClick={()=>{setEdit({index:i,value:String(item.amount)});setError('')}}>Edit target</button>)}
   </div>)}
   {error&&<p role="alert">{error}</p>}
  </section>}
  <div className="ab-scroll" tabIndex={0} aria-label="Budget plan by category">
   <SortableFinancialTable><thead><tr><th scope="col">Category</th>{period==='monthly'&&months.map(m=><th key={m} scope="col">{m}</th>)}<th scope="col">{period==='annual'?'Annual total':'Total'}</th></tr></thead>
    <tbody>{sections.map(s=><Fragment key={s.id}>
     <tr className="ab-section divider"><th scope="row">{s.label}</th>{cells(s.values)}</tr>
     {s.rows.map(r=><tr key={r.id} className="ab-item"><th scope="row">{r.label}</th>{cells(r.values,r.items,r)}</tr>)}
    </Fragment>)}<tr className="ab-net divider"><th scope="row">Net income</th>{cells(net)}</tr></tbody>
   </SortableFinancialTable>
  </div>
 </section>
}
