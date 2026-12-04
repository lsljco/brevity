import {useEffect,useRef,useState} from 'react'
import {manualReconciliationRow} from './manualReconciliation.js'
import {fmtMoney} from './projection.js'
import './ManualMatchDialog.css'

export default function ManualMatchDialog({actual,initialPlan,projection,scheduled,actuals,accounts,onReview,onClose}){
 const ref=useRef(null),[selected,setSelected]=useState(initialPlan?`${initialPlan.date}:${initialPlan.id}`:''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{const focus=document.activeElement;ref.current.showModal();return()=>focus?.focus?.()},[])
 const candidates=[]
 for(const [date,point] of projection)for(const plan of point.txns){
  try{const row=manualReconciliationRow({scheduled,actuals,accounts,planId:plan.id,actualId:actual.id,occurrenceDate:date});candidates.push({...row,key:`${date}:${plan.id}`})}catch{/* Incompatible rows are not offered as valid matches. */}
 }
 candidates.sort((a,b)=>Math.abs(Date.parse(a.occurrenceDate)-Date.parse(actual.date))-Math.abs(Date.parse(b.occurrenceDate)-Date.parse(actual.date))||a.occurrenceDate.localeCompare(b.occurrenceDate))
 const chosen=candidates.find(row=>row.key===selected)
 const review=async()=>{setBusy(true);setError('');try{if(await onReview(chosen))onClose()}catch(e){setError(e.message||'Unable to prepare this match.')}finally{setBusy(false)}}
 return <dialog ref={ref} className="manual-match-dialog" aria-labelledby="manual-match-title" onCancel={e=>{e.preventDefault();if(!busy)onClose()}}>
  <header><h2 id="manual-match-title">Match to projection</h2><button type="button" aria-label="Close match" disabled={busy} onClick={onClose}>×</button></header>
  <p><strong>{actual.name||'Bank transaction'}</strong><br/>{actual.date} · {fmtMoney(Math.abs(Number(actual.amount)))} · {actual.pending?'Pending':'Posted'}</p>
  <label>Projection<select aria-label="Projection to match" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose a projection</option>{candidates.map(row=><option key={row.key} value={row.key}>{row.occurrenceDate} · {row.plan.name} · {fmtMoney(Number(row.plan.amount))}</option>)}</select></label>
  {!candidates.length&&<p>No unmatched projection has the same amount, direction and linked account. Check the projection’s amount and account, or Undo its existing match in Action History.</p>}
  {chosen&&<p>This occurrence will be linked on {actual.date}. The cash movement will count once. Future recurring items stay unchanged.</p>}
  {actual.pending&&<p>Pending means the bank has not cleared this item yet. If it disappears or changes amount, the projection will need review again.</p>}
  <small>A match can be undone in Action History.</small>
  {error&&<p role="alert">{error}</p>}
  <footer><button disabled={busy} onClick={onClose}>Cancel</button><button disabled={busy||!chosen} onClick={review}>{busy?'Preparing…':'Review match'}</button></footer>
 </dialog>
}
