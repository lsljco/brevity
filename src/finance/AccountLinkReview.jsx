import {useEffect,useMemo,useRef,useState} from 'react'
import {accountReviewQueue} from './accountLinkReview.js'
import {compatiblePlaidAccountType} from './financeRefresh.js'
import BulkTransactionEditor from './BulkTransactionEditor.jsx'
import AutoReconciliationReport from './AutoReconciliationReport.jsx'
import {exceptionSignature,readExceptionDismissals,dismissException,filterGroupTransactions} from './exceptionDecisions.js'
import './AutoReconciliationReport.css'

export default function AccountLinkReview({allAccounts=true,accounts,actuals,scheduled=[],sources=[],readOnly,onReview,onReviewMatches,onOpenAccounts,onLoadSources,onOpenPlanned,onOpenTransaction,onReviewBulk,onCreateRule,categories=[]}){
 const [includeResolved,setIncludeResolved]=useState(false)
 const groups=useMemo(()=>accountReviewQueue(accounts,actuals,sources,{includeResolved,allAccounts}),[accounts,actuals,sources,includeResolved,allAccounts])
 const [active,setActive]=useState(null),[review,setReview]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [query,setQuery]=useState(''),[status,setStatus]=useState('all'),[choices,setChoices]=useState({})
 const [dismissed,setDismissed]=useState(()=>readExceptionDismissals(localStorage)),[showDismissed,setShowDismissed]=useState(false)
 const detailRef=useRef(null)
 useEffect(()=>{if(active!==null)detailRef.current?.scrollIntoView({block:'start',behavior:'smooth'})},[active])
 const group=groups.find(g=>g.sourceId===active)
 const rows=useMemo(()=>filterGroupTransactions(group?.transactions||[],{query,status}),[group,query,status])
 const label=(g,i)=>{
  const name=g.account?.name||g.source?.name
  const mask=g.source?.mask||g.account?.mask
  return name?[g.source?.institution||g.account?.institution,name,mask&&'ending '+mask].filter(Boolean).join(' · '):'Bank group '+(i+1)+(g.sourceId?'':' (missing source ID)')
 }
 const dismiss=g=>setDismissed(previous=>dismissException(localStorage,previous,exceptionSignature('account',g)))
 const load=async()=>{setBusy(true);setError('');setNotice('');try{await onLoadSources();setNotice("Bank details loaded.")}catch(cause){setError(cause.message||'Bank details could not be loaded.')}finally{setBusy(false)}}
 const accept=async(g,accountId=g.suggestion?.id)=>{const account=accounts.find(a=>a.id===accountId);if(!account)return;setBusy(true);setError('');setNotice('');try{if(!await onReview(account,g.sourceId))throw Error('The account link could not be prepared. Review the account details and try again.');setNotice('Review the exact account link and confirm in Action Mode.')}catch(cause){setError(cause.message||'Unable to prepare account review.')}finally{setBusy(false)}}
 return <section className="dash-card match-account-review" aria-label="Review account links">
  <h2>Review bank activity</h2>
  <p>{allAccounts?`${sources.length?new Set(sources.map(s=>s.accountId).filter(Boolean)).size+' bank accounts loaded · ':''}${groups.length} groups shown · ${groups.reduce((n,g)=>n+g.count,0)} ${includeResolved?'transactions shown':'transactions to review'}`:groups.length?`${groups.reduce((n,g)=>n+g.count,0)} transactions across ${groups.length} bank account groups need review. Open a group to categorize records, assign vendors or create rules.`:'No transactions are waiting in these groups. Categorized records remain in transaction history.'}</p>
  <div className="match-review-actions"><button aria-expanded={review} onClick={()=>setReview(v=>!v)}>{review?'Hide exceptions':'Review exceptions'}</button>{onLoadSources&&<button disabled={busy||readOnly} onClick={load}>{busy?'Preparing…':'Load bank details'}</button>}{onOpenAccounts&&<button onClick={onOpenAccounts}>Account settings</button>}</div>
  <label className="match-dismissed-toggle"><input type="checkbox" checked={includeResolved} onChange={e=>setIncludeResolved(e.target.checked)}/> Include categorized transactions</label>
  {groups.length>0&&<div className="match-account-groups">{groups.map((g,i)=><button key={g.sourceId||'missing'} className="match-group-button" aria-expanded={active===g.sourceId} aria-controls="bank-group-transactions" onClick={()=>{setActive(active===g.sourceId?null:g.sourceId);setQuery('');setStatus('all')}}><strong>{label(g,i)}</strong><span>{!g.count?(g.totalCount?'All transactions reviewed':'No activity loaded'):g.count+(g.count===1?' transaction':' transactions')+' · '+g.pending+' pending'}</span><span>{g.count?'View transactions →':'View account →'}</span></button>)}</div>}
  {group&&<section ref={detailRef} id="bank-group-transactions" className="match-group-detail" aria-label={`${label(group,groups.indexOf(group))} transactions`}>
   <div className="match-review-actions"><h3>{label(group,groups.indexOf(group))}</h3><button onClick={()=>setActive(null)}>Close group</button></div>
   <p>{group.reason}</p><details><summary>Source details</summary><p>Bank source ID: {group.sourceId||'Missing'}{group.source&&` · ${group.source.type||''} ${group.source.subtype||''}`}</p></details>
   {group.source&&!group.account&&!readOnly&&onReview&&<div className="match-review-actions"><label>Household account<select aria-label="Household account for this bank group" value={choices[group.sourceId]||group.suggestion?.id||''} onChange={e=>setChoices({...choices,[group.sourceId]:e.target.value})}><option value="">Choose an account</option>{accounts.filter(a=>!a.activityOnly&&compatiblePlaidAccountType(a,group.source)&&!accounts.some(other=>other.id!==a.id&&other.plaidAccountId===group.sourceId)).map(a=><option key={a.id} value={a.id}>{a.name}{a.plaidAccountId?' (replace existing link)':''}</option>)}</select></label><button disabled={busy||!(choices[group.sourceId]||group.suggestion?.id)} onClick={()=>accept(group,choices[group.sourceId]||group.suggestion?.id)}>Review selected account link</button></div>}
   {!group.source&&!group.account&&<p className="match-review-note">This source is not in the loaded bank details. Load bank details above; if it is still missing, verify it from the original account or statement before linking. These records remain available here.</p>}
   {allAccounts&&!group.count&&<p>{group.totalCount?'All transactions in this account are categorized.':'No bank transactions loaded for this account.'} {group.totalCount>0&&<button onClick={()=>setIncludeResolved(true)}>Show categorized transactions</button>}</p>}
   <div className="match-group-filters"><label>Find a transaction<input type="search" value={query} onChange={e=>{setQuery(e.target.value)}}/></label><label>Status<select aria-label="Filter transaction status" value={status} onChange={e=>{setStatus(e.target.value)}}><option value="all">All activity</option><option value="posted">Posted</option><option value="pending">Pending</option></select></label></div>
   <p>{rows.length} matching transactions · {group.count-group.pending} posted · {group.pending} pending</p>
   <BulkTransactionEditor key={group.sourceId} rows={rows} accounts={accounts} scheduled={scheduled} actuals={actuals} categories={categories} readOnly={readOnly} onOpen={onOpenTransaction} onReview={onReviewBulk} onCreateRule={onCreateRule}/>
  </section>}
  {review&&<section aria-label="Exception decisions" className="match-exception-decisions">
   <h3>Suggested changes</h3><p>Accept opens the exact change for approval. Dismiss leaves your records unchanged.</p>
   {groups.some(g=>g.suggestion)&&<><label className="match-dismissed-toggle"><input type="checkbox" checked={showDismissed} onChange={e=>setShowDismissed(e.target.checked)}/> Show dismissed account suggestions</label>{groups.filter(g=>g.suggestion&&(showDismissed||!dismissed.includes(exceptionSignature('account',g)))).map((g,i)=><article className="match-group-detail" key={g.sourceId}><h4>Link {label(g,i)} to {g.suggestion.name}</h4><p>{g.reason} · {g.count} transactions</p><div className="match-review-actions"><button disabled={busy||readOnly} onClick={()=>accept(g)}>Accept account suggestion</button><button disabled={busy||readOnly} onClick={()=>dismiss(g)}>Dismiss account suggestion</button></div></article>)}</>}
   {groups.length>0&&!groups.some(g=>g.suggestion)&&<p>No account link is suggested yet. Open a bank group and load bank details to verify the source.</p>}
   <AutoReconciliationReport compact scheduled={scheduled} actuals={actuals} accounts={accounts} readOnly={readOnly} onReview={onReviewMatches} onOpenPlanned={onOpenPlanned}/>
  </section>}
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </section>
}
