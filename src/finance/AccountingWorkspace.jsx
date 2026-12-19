import RulesTable from './RulesTable.jsx'
import SortableFinancialTable from './SortableFinancialTable.jsx'
import {applyTransactionRules} from './transactionRules.js'
import {createPortal} from 'react-dom'
import {useFinanceDialog} from './useFinanceDialog.js'
import CategoryTransactionsDrawer from './CategoryTransactionsDrawer.jsx'
import {useMemo,useState} from 'react'
import FinanceExport from './FinanceExport.jsx'
import {categoryRows,categoryRenameImpact,resolveCategory} from './categoryCatalog.js'
import {DEFAULT_TRANSACTION_CATEGORIES} from './categoryData.js'
import './AccountingWorkspace.css'
export default function AccountingWorkspace({data,resolvedLedger,actuals,rules,budget={},overrides={},readOnly,onEditBankTransaction,transactionEditorOpen,onReviewCategory,onRules,onOrder,onExpand,vendors,reconcile,recurring}){
 const [tab,setTab]=useState('Chart of Accounts'),[search,setSearch]=useState(''),[draft,setDraft]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const [viewCategory,setViewCategory]=useState(null)
 const dialog=useFinanceDialog(Boolean(draft)&&!viewCategory,()=>setDraft(null))
 const splitCategories=items=>items.flatMap(row=>(row.splits||[]).map(split=>split.category||split.cat))
 const rows=categoryRows([...DEFAULT_TRANSACTION_CATEGORIES,...splitCategories(data.transactions),...splitCategories(actuals),...splitCategories(Object.values(overrides)),...splitCategories(rules),...Object.values(overrides).map(t=>t.category||t.cat),...Object.values(budget.categoryLimits||{}).map(t=>t.category),...data.transactions.map(t=>t.cat||t.category),...actuals.map(t=>t.category||t.cat),...rules.map(r=>r.actions?.updateCategory?.value)],data.categoryCatalog||[])
 const effectiveActuals=useMemo(()=>draft?.originalName||viewCategory?resolvedLedger||actuals.map(t=>({...applyTransactionRules(t,rules,data.accounts,data.categoryCatalog||[]),...(overrides[t.id]||{})})):[],[resolvedLedger,actuals,rules,data.accounts,data.categoryCatalog,overrides,draft?.originalName,viewCategory])
 const impact=draft?.originalName?categoryRenameImpact(draft.originalName,{catalog:data.categoryCatalog||[],scheduled:data.transactions,actuals:effectiveActuals,rules,budget}):null
 const save=async(value=draft)=>{setBusy(true);setError('');try{if(await onReviewCategory(value)!==false)setDraft(null)}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <section className="accounting-workspace"><header><div><h1>Accounting</h1><p>Manage categories and the rules Brevity uses to fill them in.</p></div>{['Chart of Accounts','Rules'].includes(tab)&&<FinanceExport report={{title:tab,sections:[{title:tab,columns:['Name','Description','Status'].map(label=>({label})),rows:tab==='Chart of Accounts'?rows.map(row=>[row.name,row.description||'',row.enabled===false?'Inactive':'Active']):[...rules].sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'en',{numeric:true,sensitivity:'base'})).map(row=>[row.name,resolveCategory(row.actions?.updateCategory?.value||'',data.categoryCatalog||[]),row.applyToExisting?'Past and future':'Future'])}]}}/>}</header>
 <nav className="accounting-tabs" aria-label="Accounting tabs">{['Chart of Accounts','Rules','Reconcile','Recurring Transactions'].map(name=><button key={name} aria-current={tab===name?'page':undefined} onClick={()=>setTab(name)}>{({'Chart of Accounts':'Categories','Reconcile':'Match bank activity','Recurring Transactions':'Recurring activity'})[name]||name}</button>)}</nav>
 {tab==='Chart of Accounts'&&<><header><div><h2>Chart of Accounts</h2><p>Choose a category to see the transactions assigned to it.</p></div>{!readOnly&&<button onClick={()=>setDraft({id:'',name:'',description:'',enabled:true})}>Add category</button>}</header><label className="accounting-search">Search categories<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a category"/></label><div className="accounting-table"><SortableFinancialTable aria-label="Chart of accounts"><thead><tr><th>Category</th><th>Description</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.filter(r=>`${r.name} ${r.description}`.toLowerCase().includes(search.toLowerCase())).map(row=><tr key={row.id}><td><button className="accounting-record-link" onClick={()=>setViewCategory(row.name)}>{row.name}</button></td><td>{row.description||'—'}</td><td>{row.enabled===false?'Inactive':'Active'}</td><td><button disabled={readOnly||['Income','Transfer','Uncategorized'].includes(row.name)} onClick={()=>{setDraft({...row,originalName:row.name});setError('')}}>Edit</button></td></tr>)}</tbody></SortableFinancialTable></div></>}
 {tab==='Rules'&&<RulesTable actuals={actuals} overrides={overrides} onExpand={onExpand} rules={rules} accounts={data.accounts} vendors={vendors} readOnly={readOnly} onOpen={onRules} onOrder={onOrder}/>}
 {tab==='Reconcile'&&reconcile}{tab==='Recurring Transactions'&&recurring}
 {draft&&!viewCategory&&!draft.replaceCategory&&createPortal(<div className="accounting-backdrop"><section ref={dialog} className="accounting-drawer" role="dialog" aria-modal="true" aria-label={draft.id?'Edit category':'Add category'}><header><h2>{draft.id?'Edit category':'Add category'}</h2><button aria-label="Close category editor" onClick={()=>setDraft(null)}>×</button></header><label>Category name<input autoFocus maxLength={120} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Description<input value={draft.description||''} onChange={e=>setDraft({...draft,description:e.target.value})}/></label><label><input type="checkbox" checked={draft.enabled!==false} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/> Active</label>{impact&&draft.name.trim()!==draft.originalName&&<p role="status">Renaming updates {impact.actuals} retained bank transactions, {impact.scheduled} scheduled items, {impact.rules} rules, and {impact.budgets} category budgets. Bank descriptions and vendor names stay unchanged. Forecasts and reports use the updated category.</p>}<p>Renaming keeps linked history connected. Making a category inactive removes it from choices while retaining past records.</p>{draft.id&&<button type="button" onClick={()=>setDraft({...draft,id:'',originalName:undefined})}>Create a separate category instead</button>}<p>A separate category leaves existing transactions, budgets, and rules in their current category. Vendor assignment is optional.</p>{draft.id&&<button type="button" onClick={()=>{setError('');setDraft({...draft,replaceCategory:true,replacementId:'',replacementName:''})}}>Delete category</button>}{error&&<p role="alert">{error}</p>}<footer><button disabled={busy||!draft.name.trim()} onClick={()=>save()}>{busy?'Preparing…':'Review changes'}</button><button onClick={()=>setDraft(null)}>Cancel</button></footer></section></div>,document.body)}
 {draft?.replaceCategory&&!viewCategory&&createPortal(<div className="accounting-backdrop"><section ref={dialog} className="accounting-drawer" role="dialog" aria-modal="true" aria-label="Delete category">
   <header><h2>Delete {draft.originalName}</h2><button aria-label="Close category editor" onClick={()=>setDraft(null)}>×</button></header>
   <p>Choose where to move {impact.actuals} bank transactions and {impact.scheduled} scheduled items. Linked rules and category budgets will use the replacement.</p>
   <button onClick={()=>setViewCategory(draft.originalName)}>View transactions</button>
   <label>Replacement category<select autoFocus value={draft.replacementId} onChange={e=>{setError('');setDraft({...draft,replacementId:e.target.value,replacementName:''})}}>
     <option value="">Choose a category</option>
     {rows.filter(row=>row.id!==draft.id&&row.enabled!==false&&!['income','transfer','uncategorized'].includes(row.name.toLowerCase())).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
     <option value="new">Create a new category…</option>
   </select></label>
   {draft.replacementId==='new'&&<label>New category name<input maxLength={120} value={draft.replacementName} onChange={e=>{setError('');setDraft({...draft,replacementName:e.target.value})}}/></label>}
   {error&&<p role="alert">{error}</p>}
   <footer><button disabled={busy||!draft.replacementId||(draft.replacementId==='new'&&!draft.replacementName.trim())} onClick={()=>{
     const creating=draft.replacementId==='new'
     const name=creating?draft.replacementName.trim():rows.find(row=>row.id===draft.replacementId)?.name
     if(!name)return
     if(creating&&rows.some(row=>[row.name,...(row.aliases||[])].some(label=>label.toLowerCase()===name.toLowerCase()))){setError('That category already exists. Choose it from the replacement list.');return}
     save({...draft,name})
   }}>{busy?'Preparing…':'Review deletion'}</button><button onClick={()=>{setError('');setDraft({...draft,replaceCategory:false})}}>Back</button></footer>
 </section></div>,document.body)}
 {viewCategory&&!transactionEditorOpen&&<CategoryTransactionsDrawer onEditBankTransaction={readOnly?undefined:onEditBankTransaction} name={viewCategory} data={data} actuals={effectiveActuals} onClose={()=>setViewCategory(null)} backLabel={draft?'Back to deletion':'Back to categories'}/>}
 </section>
}
