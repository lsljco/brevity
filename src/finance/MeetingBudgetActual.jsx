import SortableFinancialTable from './SortableFinancialTable.jsx'
import MetricDrilldown from './MetricDrilldown.jsx'
import {budgetTransactionBreakdown} from './budgetTransactionBreakdown.js'
import {weeklyBudgetActual} from './weeklyBudgetActual.js'
import './FinanceMeetingPacket.css'
import './BudgetComparison.css'
import FinanceExport from './FinanceExport.jsx'
import {useMemo,useState} from 'react'
import {meetingBudgetActual,budgetActualMatches} from './meetingBudgetActual.js'
import {prepareDirectAction} from '../assistant/assistantApi.js'
import {requestActionReview} from '../assistant/actionEvents.js'
import {getAcknowledgedSharedStateVersion} from '../household/sharedState.js'
import BudgetItemEditor from './BudgetItemEditor.jsx'
import {DEFAULT_TRANSACTION_CATEGORIES,loadStoredCategoryOptions,mergeCategoryOptions} from './categoryData.js'
import {storedCategoryCatalog} from './categoryCatalog.js'
const money=n=>n==null?'Unavailable':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n)
// Mount the full category list only for pickers the user opens.
function BudgetCategorySelect({options,canCreate,...props}){
 const [opened,setOpened]=useState(false)
 const activate=()=>setOpened(true)
 return <select {...props} onFocus={activate} onPointerDown={activate}>
  <option value="">Select category</option>
  {canCreate&&<option value="__create__">+ Create category…</option>}
  {opened?options.map(c=><option key={c}>{c}</option>):props.value?<option>{props.value}</option>:null}
 </select>
}

export default function MeetingBudgetActual({data,asOf,readOnly,budgetMonth,onBudgetMonthChange}){
 const [period,setPeriod]=useState('monthly'),[weekDate,setWeekDate]=useState(asOf),[groupBy,setGroupBy]=useState('category')
 const [adding,setAdding]=useState(false)
 const [localMonth,setLocalMonth]=useState(asOf.slice(0,7)),[direction,setDirection]=useState('expense'),[filter,setFilter]=useState('all'),[custom,setCustom]=useState(50),[detail,setDetail]=useState(null),[categories,setCategories]=useState({}),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const month=budgetMonth??localMonth,setMonth=onBudgetMonthChange??setLocalMonth
 const model=useMemo(()=>period==='weekly'?weeklyBudgetActual(data,weekDate,asOf):meetingBudgetActual(data,month,asOf),[data,month,asOf,period,weekDate])
 const threshold=filter==='75'?75:filter==='50'?50:custom
 const rows=(period==='weekly'&&groupBy==='item'?model.items:model.rows).filter(r=>budgetActualMatches(r,direction,filter,threshold))
 const selected=detail&&rows.find(r=>(r.id||r.direction+':'+r.category)===detail.key)
 const detailAmounts=selected?{Budget:selected.budget,Actual:selected.posted,
  Balance:selected.budget==null||selected.posted==null?null:selected.budget-selected.posted}:null
 const budgetDetail=selected&&budgetTransactionBreakdown({
  selections:[{model,rows:[selected]}],accounts:data.accounts||[],label:selected.displayName||selected.category,
  metric:detail.metric,amount:detailAmounts[detail.metric],
 })
 const [editor,setEditor]=useState(null)
 const [name,setName]=useState('')
 const options=useMemo(()=>mergeCategoryOptions(DEFAULT_TRANSACTION_CATEGORIES,['Transportation','Health','Debt','Food','Dining Out','Household','Family','Discretionary'],loadStoredCategoryOptions(localStorage),model.rows.filter(r=>r.direction==='expense').map(r=>r.category)).filter(c=>!['income','transfer','uncategorized','unclassified','unknown'].includes(c.toLowerCase())),[model,data])
 const openEditor=id=>{setEditor(id);setName('');setError('')}
 async function review(t,create=false){
  if(readOnly||busy)return
  setBusy(true);setError('')
  try{
   const category=create?name.trim():categories[t.id]
   if(!category)throw Error('Enter a category name.')
   if(create){
    const key=category.toLowerCase()
    if(['income','transfer','uncategorized','unclassified','unknown'].includes(key))throw Error('This name is reserved. Choose another category name.')
    if(options.some(c=>c.toLowerCase()===key)||storedCategoryCatalog().some(c=>[c.name,...(c.aliases||[])].some(n=>n.toLowerCase()===key)))throw Error('This category already exists. Choose it from the list or enter a different name.')
   }
   const operations=[]
   if(t)operations.push({type:'transaction.categorize',targetId:t.id,description:'Classify this posted transaction',payload:{category}})
   if(create)operations.push({type:'finance.category.save',description:'Create a household expense category',payload:{name:category,enabled:true}})
   const result=await prepareDirectAction({summary:t?(create?'Create '+category+' and classify ':'Classify ')+(t.name||'transaction')+' as '+category:'Create category: '+category,operations,expectedVersion:getAcknowledgedSharedStateVersion(localStorage,t?'lslj_tx_overrides_v1':'lslj_finance_v9')})
   if(!result?.proposal?.id)throw Error('Unable to prepare the category review.')
   requestActionReview(result.proposal)
   setEditor(null)
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 function categoryEditor(t){
  return <form className="spending-editor" aria-label="Create expense category" onSubmit={e=>{e.preventDefault();review(t,true)}}>
   <label>New category name<input autoFocus required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
   {error&&<p role="alert">{error}</p>}
   <button disabled={busy||!name.trim()}>{t?'Review category and classification':'Review new category'}</button>
   <button type="button" disabled={busy} onClick={()=>{setEditor(null);setError('')}}>Cancel</button>
  </form>
 }
 if(adding&&!readOnly)return <section className="fm-brief-panel fm-budget-actual" aria-label="Budget versus actual"><BudgetItemEditor data={data} initialMonth={month} onClose={()=>setAdding(false)}/></section>
 return <section className="fm-budget-actual budget-comparison" aria-label="Budget versus actual"><div className="fm-budget-title"><h2>Budget vs. Actual</h2>{!readOnly&&<button type="button" onClick={()=>setAdding(true)}>Add to Budget</button>}
<FinanceExport report={{title:`Budget vs Actual ${model.from} to ${model.end}`,notes:[`Activity: ${direction}; filter: ${filter}; threshold: ${threshold}%. Posted through ${model.to}. Unclassified expenses remain included.`],sections:[{title:'Filtered categories',columns:['Category','Type',period==='weekly'?'Weekly cash forecast plan':'Monthly target','Actual','Percent'].map(label=>({label})),rows:rows.map(r=>[r.displayName||r.category,r.direction,r.budget??'Not set',r.posted??'Unavailable',r.budget>0&&r.posted!=null?(r.posted/r.budget*100).toFixed(1):'Unavailable'])},{title:'Unclassified spending',columns:['Date','Merchant','Amount'].map(label=>({label})),rows:model.unclassified.map(t=>[t.date,t.name,Number(t.amount)])}]}}/></div>
<div className="fm-packet-controls"><label>Budget period<select aria-label="Budget period" value={period} onChange={e=>setPeriod(e.target.value)}><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label>{period==='weekly'?<><label>Week containing<input type="date" aria-label="Week containing" value={weekDate} onChange={e=>e.target.value&&setWeekDate(e.target.value)}/></label><label>Group by<select value={groupBy} onChange={e=>setGroupBy(e.target.value)}><option value="category">Category</option><option value="item">Scheduled item / payee</option></select></label></>:<label>Budget month<input type="month" aria-label="Budget month" value={month} onChange={e=>e.target.value&&setMonth(e.target.value)}/></label>}<label>Activity<select aria-label="Budget activity" value={direction} onChange={e=>setDirection(e.target.value)}><option value="all">All income and expenses</option><option value="expense">Expenses</option><option value="income">Income</option></select></label><label>Show categories<select aria-label="Budget category filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All categories</option><option value="over">{direction==='income'?'Above income target':'Over budget / target'}</option><option value="50">Over 50%</option><option value="75">Over 75%</option><option value="custom">Custom percentage</option><option value="missing">Budget not set</option></select></label>{filter==='custom'&&<label>More than (%)<input type="number" min="0" step="1" value={custom} onChange={e=>setCustom(Math.max(0,Number(e.target.value)))}/></label>}</div><p className="bc-context">
 {period==='weekly'?`Scheduled for ${model.from} through ${model.end}. `:'Full monthly targets. '}
 Posted through {model.to}. Select an amount to see its scheduled and posted transactions.
</p>
<div className="fm-packet-table bc-scroll" tabIndex={0} role="region" aria-label="Budget comparison by category">
<SortableFinancialTable className="bc-table">
<thead><tr>{[period==='weekly'&&groupBy==='item'?'Item':'Category',period==='weekly'?'Plan':'Budget','Actual',direction==='income'?'Received':direction==='expense'?'Spent':'Progress','Balance'].map(h=><th key={h}>{h}</th>)}</tr></thead>
<tbody>{rows.map(r=>{const key=r.id||r.direction+':'+r.category,percent=r.budget>0&&r.posted!=null?r.posted/r.budget*100:null,delta=r.posted==null||r.budget==null?null:r.budget-r.posted;
 const income=r.direction==='income'
 const name=r.displayName||r.category
 const openDetails=metric=>setDetail({key,metric})
 const amountButton=(amount,metric,text=money(amount))=>(
  <button type="button" className="bc-amount" aria-label={name+' '+metric.toLowerCase()+' '+text+' transaction breakdown'} onClick={()=>openDetails(metric)}>{text}</button>
 )
 const status=delta==null?'':delta<0?(income?'above target':'over budget'):(income?'to receive':'remaining')
 return <tr key={key} className={delta<0?(income?'bc-above':'bc-over'):''}>
 <td data-sort-value={r.displayName||r.category}>
 <button type="button" className="bc-name" onClick={()=>openDetails('Budget')}>{name}</button>
 {direction==='all'&&<span className="bc-kind">{income?'Income':'Expense'}</span>}</td>
 <td data-label={period==='weekly'?'Plan':'Budget'}>{r.budget==null?<span className="bc-muted">{r.unmatched?'Unmatched':'Not set'}</span>:amountButton(r.budget,'Budget')}</td>
 <td data-label="Actual" className="bc-actual">{r.posted==null?money(r.posted):amountButton(r.posted,'Actual')}</td>
 <td data-label={income?'Received':'Spent'}>{percent==null?'—':<>{percent.toFixed(1)}%
 <progress aria-label={`${r.category} percentage`} max="100" value={Math.min(percent,100)}/></>}</td>
 <td data-label="Balance" data-sort-value={delta==null?'':String(delta)}>{delta==null?'—':<>{amountButton(delta,'Balance',money(Math.abs(delta)))}<span className="bc-status">{status}</span></>}</td>
 </tr>})}
 {!rows.length&&<tr><td colSpan="5">No categories match these filters.</td></tr>}</tbody>
</SortableFinancialTable></div>{period==='weekly'&&groupBy==='item'&&<p>Item comparisons use exact vendor IDs or merchant names within the same account. Unmatched actuals remain visible and are not assigned to a bill by assumption.</p>}<small>{rows.length} {period==='weekly'&&groupBy==='item'?'items':'categories'} shown · Bank data {data.transactionFreshnessStatus||'unknown'}.</small>
<div className="bc-review"><h3>Unclassified spending</h3>{!readOnly&&<button type="button" onClick={()=>openEditor(true)}>Create category</button>}</div>
{editor===true&&!readOnly&&categoryEditor(null)}<p>{model.available?`${model.unclassified.length} transactions · ${money(model.unclassified.reduce((n,t)=>n+Number(t.amount),0))}`:'Actual spending unavailable for this account scope.'} Included in expense totals, regardless of category filters.</p>{error&&editor===null&&<p role="alert">{error}</p>}{model.unclassified.length>0&&<div className="fm-packet-table bc-unclassified"><SortableFinancialTable><thead><tr><th>Date</th><th>Merchant</th><th>Account</th><th>Amount</th><th>Category</th></tr></thead><tbody>{model.unclassified.map(t=><tr key={t.id}><td>{t.date}</td><td>{t.name||t.merchant_name}</td><td>{data.accounts?.find(a=>a.plaidAccountId===t.accountId)?.name}</td><td>{money(Number(t.amount))}</td><td data-sort-value={categories[t.id]||''}><BudgetCategorySelect options={options} canCreate={!readOnly} aria-label={`Category for ${t.name||t.id}`} disabled={readOnly||busy} value={categories[t.id]||''} onChange={e=>{if(e.target.value==='__create__')openEditor(t.id);else{setEditor(null);setError('');setCategories({...categories,[t.id]:e.target.value})}}}/>{editor===t.id&&!readOnly?categoryEditor(t):<button disabled={readOnly||busy||!categories[t.id]} onClick={()=>review(t)}>Review classification</button>}</td></tr>)}</tbody></SortableFinancialTable></div>}
{budgetDetail&&<MetricDrilldown node={budgetDetail} onClose={()=>setDetail(null)}/>}
</section>
}
