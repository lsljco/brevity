import {ledgerBudgetedIds} from './dashboardMonthOutlook.js'
import {getHouseholdDateKey} from './financeTime.js'
import SortableFinancialTable from './SortableFinancialTable.jsx'
import {useFinancialListSort} from './FinancialListSort.jsx'
import {BANK_TRANSACTION_SORT_OPTIONS} from './transactionSorting.js'
import {createPortal} from 'react-dom'
import {useFinanceDialog} from './useFinanceDialog.js'
import {useEffect,useMemo,useState} from 'react'
import {actualTransactionKind,isTransferTransaction} from './reportingData.js'
import {mergeCategoryOptions,DEFAULT_TRANSACTION_CATEGORIES} from './categoryData.js'
import VendorSelector from './VendorSelector.jsx'
import {hasMatchingCategoryRule,acceptedByRule} from './transactionRules.js'
import {fmtMoney} from './projection.js'
import './AccountingWorkspace.css'
export default function BulkTransactionEditor({rows:sourceRows=[],audit=null,accounts=[],scheduled=[],actuals=[],readOnly,onReview,onOpen,onCreateRule,categories=[]}){
 const [selected,setSelected]=useState(new Set()),[page,setPage]=useState(0),[mode,setMode]=useState(''),[category,setCategory]=useState(''),[vendorId,setVendorId]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const [uncategorizedOnly,setUncategorizedOnly]=useState(false)
 const categoryOf=row=>String(row.category||row.cat||'').trim()
 const isUncategorized=row=>!categoryOf(row)||categoryOf(row).toLowerCase()==='uncategorized'
 const today=getHouseholdDateKey()
 const [onlyReview,setOnlyReview]=useState(false)
 const rows=useMemo(()=>sourceRows.filter(t=>(!uncategorizedOnly||isUncategorized(t))&&(!onlyReview||audit?.details.get(t.id)?.review)),[sourceRows,uncategorizedOnly,onlyReview,audit])
 const rowKey=useMemo(()=>JSON.stringify(rows.map(t=>t.id)),[rows])
 const decisions=audit?[...audit.details.values()]:[]
 const canAccept=row=>!acceptedByRule(row)&&!isUncategorized(row)&&row._acceptedCategory!==categoryOf(row)
 const dialog=useFinanceDialog(Boolean(mode),()=>setMode(''))
 const eligible=useMemo(()=>rows.filter(r=>r.id&&!r.pending&&!isTransferTransaction(r)),[rows]),ids=useMemo(()=>new Set(eligible.map(r=>r.id)),[eligible])
 useEffect(()=>{setSelected(old=>new Set([...old].filter(id=>ids.has(id))))},[ids])
 useEffect(()=>{setPage(0)},[rowKey])
 const from=useMemo(()=>sourceRows.reduce((first,row)=>/^\d{4}-\d{2}-\d{2}$/.test(row.date)&&(!first||row.date<first)?row.date:first,'' ).slice(0,7),[sourceRows])
 const budgeted=useMemo(()=>audit?.budgeted||ledgerBudgetedIds({accounts,scheduled,actuals,from:from && from+'-01',today}),[audit,accounts,scheduled,actuals,from,today])
 const sortOptions=[...BANK_TRANSACTION_SORT_OPTIONS,{key:'budgeted',label:'Budgeted',value:row=>Number(budgeted.has(row.id))}]
 const listSort=useFinancialListSort(sortOptions,'bank transactions')
 useEffect(()=>{setPage(0)},[listSort.sortKey,listSort.sortDirection])
 const pageRows=listSort.sortRows(rows).slice(page*50,(page+1)*50),chosen=[...selected].filter(id=>ids.has(id)),pageIds=pageRows.filter(r=>ids.has(r.id)).map(r=>r.id)
 const ruleMatches=eligible.filter(row=>canAccept(row)&&hasMatchingCategoryRule(row))
 const selectedForAcceptance=eligible.filter(row=>selected.has(row.id)&&canAccept(row))
 const accept=async records=>{
   if(busy||readOnly||!records.length)return
   setBusy(true);setError('')
   try{
     const result=await onReview({transactionIds:records.map(row=>row.id),acceptedCategories:records.map(categoryOf)})
     if(result!==false)setSelected(new Set())
   }catch(cause){setError(cause.message||'Unable to prepare category acceptance.')}finally{setBusy(false)}
 }
 const toggle=(id,checked)=>setSelected(old=>{const next=new Set(old);checked?next.add(id):next.delete(id);return next})
 const review=async()=>{setBusy(true);setError('');try{if(await onReview({transactionIds:chosen,...(mode==='category'?{category}:{vendorId})})!==false){setMode('');setSelected(new Set())}}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <section className="bulk-transactions" aria-label="Bank transaction ledger">{audit&&<div style={{padding:'10px 4px',lineHeight:1.6}}>
 <strong>Reconciliation</strong> · {decisions.length} records · {decisions.filter(r=>r.match).length} forecast matches · {decisions.filter(r=>r.funding).length} lender funding transfers · {decisions.filter(r=>r.paired).length} balanced transfer entries
 <div style={{fontSize:12}}>Category only counts toward a monthly target without clearing a bill. Transfers can fund a plan without counting as spending. Pending amounts stay separate.</div>
 <button type="button" aria-pressed={onlyReview} onClick={()=>{setOnlyReview(v=>!v);setUncategorizedOnly(false)}}>{onlyReview?'Show all records':'Review exceptions'} ({decisions.filter(r=>r.review).length})</button>
 </div>}<div className="bulk-selection"><button aria-pressed={uncategorizedOnly} onClick={()=>{setOnlyReview(false);setUncategorizedOnly(value=>!value);setPage(0)}}>Uncategorized only</button><label><input type="checkbox" aria-label="Select this page" disabled={readOnly||!pageIds.length} checked={pageIds.length>0&&pageIds.every(id=>selected.has(id))} onChange={e=>setSelected(old=>{const next=new Set(old);pageIds.forEach(id=>e.target.checked?next.add(id):next.delete(id));return next})}/> Select page</label>{!readOnly&&<button disabled={!ruleMatches.length} onClick={()=>setSelected(new Set(ruleMatches.map(row=>row.id)))}>Select rule matches ({ruleMatches.length})</button>}{chosen.length>0&&<><strong>{chosen.length} selected</strong><button disabled={busy||!selectedForAcceptance.length} onClick={()=>accept(selectedForAcceptance)}>Accept selected ({selectedForAcceptance.length})</button><button onClick={()=>{setMode('category');setError('')}}>Change category</button><button onClick={()=>{setMode('vendor');setError('')}}>Assign vendor</button><button onClick={()=>setSelected(new Set())}>Clear selection</button></>}</div>
 {error&&!mode&&<p role="alert">{error}</p>}{listSort.controls}<div className="accounting-table bank-ledger"><SortableFinancialTable aria-label="Bank transactions" manualSorting sortState={listSort.sortKey?{column:sortOptions.findIndex(option=>option.key===listSort.sortKey)+1,direction:listSort.sortDirection}:null} onSort={next=>listSort.setSort(next?{key:sortOptions[next.column-1].key,direction:next.direction}:null)}><thead><tr><th>Select</th><th>Date</th><th>Description</th><th>Category</th><th>Vendor</th><th>Amount</th><th>Status</th><th>Budgeted</th><th>Actions</th></tr></thead><tbody>{pageRows.map(row=><tr key={row.id}><td><input type="checkbox" aria-label={`Select ${row.name} ${row.date}`} checked={selected.has(row.id)} disabled={readOnly||!ids.has(row.id)} onChange={e=>toggle(row.id,e.target.checked)}/></td><td>{row.date}</td><td><button className="accounting-record-link" disabled={readOnly} onClick={()=>onOpen(row)}>{row.name}</button><small>{row.pending?'Pending · not realized':actualTransactionKind(row)==='income'?'Realized income':actualTransactionKind(row)==='transfer'?'Transfer':actualTransactionKind(row)==='other-inflow'?'Refund / other credit':'Posted expense'}</small>{audit&&<small style={{display:'block',whiteSpace:'normal',fontSize:12,color:audit.details.get(row.id)?.review?'#e6bd77':'inherit'}}>{audit.details.get(row.id)?.account} · {audit.details.get(row.id)?.label}</small>}</td><td data-label="Category">{row.category||row.cat||'Uncategorized'}</td><td data-label="Vendor">{row.vendorId?row.vendorName||'Assigned':'Not assigned'}</td><td>{Number(row.amount)<0?'+':'−'}{fmtMoney(Math.abs(Number(row.amount)))}</td><td data-label="Status">{row.pending?'Pending':'Posted'}</td>
 <td style={{textAlign:'center'}} aria-label={budgeted.has(row.id)?'Budgeted':'Unbudgeted'}>{budgeted.has(row.id)?'✓':''}<span className="ledger-budget-label">{budgeted.has(row.id)?'Budgeted':'Unbudgeted'}</span></td><td><div className="transaction-row-actions">{!readOnly&&ids.has(row.id)&&canAccept(row)&&<button disabled={busy} aria-label={`Accept category for ${row.name}`} onClick={()=>accept([row])}>Accept</button>}{acceptedByRule(row)&&<span>Accepted by rule</span>}{row._acceptedCategory&&row._acceptedCategory===categoryOf(row)&&<span>Accepted</span>}<button disabled={readOnly} onClick={()=>onOpen(row)} aria-label={`Edit transaction ${row.name} ${row.date}`}>Edit</button>{onCreateRule&&<button disabled={readOnly} onClick={()=>onCreateRule(row)} aria-label={`Create rule from ${row.name} ${row.date}`}>Create rule</button>}</div></td></tr>)}</tbody></SortableFinancialTable></div>{!rows.length&&<p>No matching transactions.</p>}<footer><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page+1} of {Math.max(1,Math.ceil(rows.length/50))}</span><button disabled={(page+1)*50>=rows.length} onClick={()=>setPage(p=>p+1)}>Next</button></footer><details><summary>Selection details</summary><p>Select rule matches selects posted transactions across all filtered pages whose current category matches a saved rule that applied it. Already accepted categories are skipped. Pending transactions and transfers are excluded from category and vendor bulk edits.</p></details>
 {mode&&createPortal(<div className="accounting-backdrop"><section ref={dialog} className="accounting-drawer" role="dialog" aria-modal="true" aria-label={mode==='category'?'Change category':'Assign vendor'}><header><h2>{mode==='category'?'Change category':'Assign vendor'}</h2><button aria-label="Close bulk editor" onClick={()=>setMode('')}>×</button></header><p>{chosen.length} selected transactions</p>{mode==='category'?<><label>Category<input autoFocus list="bulk-category-options" maxLength={120} value={category} onChange={e=>setCategory(e.target.value)}/></label><datalist id="bulk-category-options">{mergeCategoryOptions(categories,DEFAULT_TRANSACTION_CATEGORIES).map(c=><option key={c} value={c}/>)}</datalist><p>Vendor assignment is optional.</p></>:<VendorSelector value={vendorId} onChange={setVendorId} label="Bulk vendor"/>}<p>{mode==='category'?'Category only':'Vendor only'} · Amounts stay unchanged.</p>{error&&<p role="alert">{error}</p>}<footer><button disabled={busy||!chosen.length||(mode==='category'?!category.trim():!vendorId)} onClick={review}>{busy?'Preparing…':'Review changes'}</button><button onClick={()=>setMode('')}>Cancel</button></footer></section></div>,document.body)}
 </section>
}
