import {Fragment,useState} from 'react'
import {applyTransactionRules} from './transactionRules.js'
import {storedCategoryCatalog} from './categoryCatalog.js'
import {bothDirectionsCriteria,criteriaForSavedRule,describeRuleCriteria} from './ruleCriteria.js'
import './RulesTable.css'

const columns=[['name','Rule name'],['category','Record as'],['details','Details'],['account','Associated accounts'],['applies','Apply to']]
const collator=new Intl.Collator('en',{sensitivity:'base',numeric:true})

function describe(rule,accounts,vendors){
  let criteria=[]
  try{criteria=criteriaForSavedRule(rule)}catch{ /* keep legacy rules accessible */ }
  const directions=new Set(criteria.filter(c=>c.field==='direction').map(c=>c.value))
  const mixed=criteria.some(c=>c.join==='or')
  const direction=!mixed&&directions.size===1?[...directions][0]:''
  const scope=rule.conditions?.accounts
  const accountName=id=>accounts.find(a=>String(a.id)===String(id))?.name||'Unknown account'
  const ids=criteria.filter(c=>c.field==='account').map(c=>c.value)
  const account=scope?.on?accountName(scope.value):ids.length?(mixed?'See details':ids.map(accountName).join(', ')):'All bank accounts'
  const visible=criteria.filter(c=>mixed||c.field!=='direction')
  const details=!criteria.length?'Review criteria':visible.length&&visible[0].value!==''?describeRuleCriteria(visible,accounts):'All matching activity'
  const vendor=rule.actions?.assignVendor
  return {rule,name:rule.name||'Untitled rule',category:rule.actions?.updateCategory?.on?rule.actions.updateCategory.value:'No category change',
    vendor:vendor?.on?vendors.find(v=>v.id===vendor.value)?.name:'',account,details,direction,
    applies:direction==='income'?'Deposits':direction==='expense'?'Withdrawals':mixed&&directions.size?'See details':'Both'}
}

export default function RulesTable({rules,actuals=[],overrides={},onExpand,accounts=[],vendors=[],readOnly,onOpen,onOrder}){
  const [query,search]=useState('')
  const [field,setField]=useState('')
  const [sort,setSort]=useState({key:'name',ascending:true})
  function sortBy(key){
    setMenu(null)
    setSort({key,ascending:sort.key!==key||!sort.ascending})
  }
  const [selected,select]=useState([])
  const [draft,setDraft]=useState(null)
  const [menu,setMenu]=useState(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const live=[...rules].reverse()
  const changed=draft&&draft.base!==JSON.stringify(live.map(r=>r.id))
  const order=changed?live:draft?.rows||live
  const rows=order.map(r=>describe(r,accounts,vendors)).filter(row=>{
    if(draft)return true
    const value=field?row[field]:[...columns.map(([key])=>row[key]),row.vendor].join(' ')
    return String(value||'').toLowerCase().includes(query.trim().toLowerCase())
  })
  if(!draft)rows.sort((a,b)=>(collator.compare(a[sort.key],b[sort.key])||collator.compare(a.name,b.name))*(sort.ascending?1:-1))
  const all=rows.length>0&&rows.every(x=>selected.includes(x.rule.id))
  const picked=order.filter(r=>selected.includes(r.id))
  const [preview,setPreview]=useState(null)
  function previewExpansion(mode='all'){
    setError('')
    const updates=[],skipped=[]
    const next=rules.map(rule=>{
      try{
        if(mode==='skip'&&selected.includes(rule.id))return rule
        const criteria=bothDirectionsCriteria(rule,mode==='keep'&&selected.includes(rule.id))
        if(JSON.stringify(criteria)===JSON.stringify(criteriaForSavedRule(rule)))return rule
        updates.push({id:rule.id,criteria})
        return {...rule,criteria}
      }catch{skipped.push(rule.name);return rule}
    })
    const catalog=storedCategoryCatalog()
    const changes=[]
    for(const tx of actuals){
      if(tx.pending||overrides[tx.id]?._deleted)continue
      const before=applyTransactionRules(tx,rules,accounts,catalog)
      const after=applyTransactionRules(tx,next,accounts,catalog)
      const label=row=>[overrides[tx.id]?.category||row.category||'Uncategorized',vendors.find(v=>v.id===row._ruleVendorId)?.name].filter(Boolean).join(' · ')
      if(label(before)!==label(after))changes.push([tx.date,tx.merchant_name||tx.name,label(before)+' → '+label(after)].join(' · '))
    }
    setPreview({mode,updates,skipped,changes,base:JSON.stringify(rules)})
  }
  async function expand(){
    setBusy(true);setError('')
    try{if(await onExpand(preview.updates))setPreview(null)}catch(e){setError(e.message)}finally{setBusy(false)}
  }
  function begin(){
    search('');setMenu(null);setError('')
    setDraft({base:JSON.stringify(live.map(r=>r.id)),rows:live})
  }
  function move(ids,index){
    const rest=order.filter(r=>!ids.includes(r.id))
    rest.splice(index,0,...order.filter(r=>ids.includes(r.id)))
    setDraft({...draft,rows:rest})
  }
  async function save(){
    setBusy(true);setError('')
    try{if(await onOrder(order)){setDraft(null);select([])}}catch(e){setError(e.message)}finally{setBusy(false)}
  }
  const edit=rule=>{setMenu(null);onOpen({fromTable:true,savedRule:rule})}
  return <section className="rt-panel" aria-label="Transaction rules" onKeyDown={e=>{if(e.key==='Escape')setMenu(null)}}>
    <div className="rt-bar">
      <h2>Transaction Rules <small>{rows.length}</small></h2>
      {!readOnly&&(draft?<><button disabled={busy} onClick={()=>{setDraft(null);setError('')}}>Cancel</button>
        <button className="rt-primary" disabled={busy||changed||order.every((r,i)=>r.id===live[i].id)} onClick={save}>Review order</button></>:<>
        {onExpand&&<button disabled={busy||!rules.length} onClick={()=>previewExpansion()}>Update all rules</button>}
        <button disabled={rules.length<2} onClick={begin}>⠿ Change Order</button>
        <button className="rt-primary" onClick={()=>onOpen({fromTable:true})}>+ New Rule</button></>)}
    </div>
    {preview&&!draft&&<div>
      <strong>{preview.updates.length} rules to update · {preview.changes.length} posted category or vendor changes</strong>
      <p>{preview.mode==='keep'?'Selected rules keep their text comparisons and allow both directions. Other rules use the following settings. ':preview.mode==='skip'?'Selected rules stay unchanged. ':''}Use Contains for exact merchant and statement matches and allow deposits and withdrawals. Short names may match inside longer names. Account, amount, history and priority settings stay in place.</p>
      {preview.skipped.length>0&&<p>Review separately · {preview.skipped.join(', ')}</p>}
      <details><summary>Preview posted activity</summary>{preview.changes.map((line,i)=><p key={i}>{line}</p>)}</details>
      <button disabled={busy||!preview.updates.length||preview.base!==JSON.stringify(rules)} onClick={expand}>Review rule updates</button>
      <button disabled={busy} onClick={()=>setPreview(null)}>Cancel</button>
    </div>}
    <div className="rt-tools">
      <span>{draft?'Rules at the top have the highest priority.':'Sort any column without changing priority.'}</span>
      {!draft&&<div className="rt-search">
        <select aria-label="Search in" value={field} onChange={e=>{setField(e.target.value);select([]);setMenu(null)}}>
          <option value="">All columns</option>
          {[...columns,['vendor','Vendor']].map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
        <input type="search" aria-label="Search rules" placeholder="Search rules…" value={query} onChange={e=>{search(e.target.value);select([]);setMenu(null)}}/>
        {(query||field||sort.key!=='name'||!sort.ascending)&&<button onClick={()=>{search('');setField('');select([]);setMenu(null);setSort({key:'name',ascending:true})}}>Reset</button>}
      </div>}
      {picked.length>0&&<><strong>{picked.length} selected</strong>
        {!draft&&onExpand&&<>
          <button disabled={busy} onClick={()=>previewExpansion('keep')}>Update all, keep selected text exact</button>
          <button disabled={busy} onClick={()=>previewExpansion('skip')}>Update all except selected</button>
        </>}
        {draft&&!changed?<><button disabled={busy} onClick={()=>move(selected,0)}>Move to top</button><button disabled={busy} onClick={()=>move(selected,order.length)}>Move to bottom</button></>:!draft&&<button onClick={begin}>Reorder selected</button>}
        <button onClick={()=>select([])}>Clear</button></>}
    </div>
    {(changed||error)&&<p role="alert">{changed?'Rules changed. Cancel and reopen Change Order.':error}</p>}
    <div className="rt-scroll" tabIndex={0} aria-label="Rule priority list">
      <table><thead><tr>
        {!readOnly&&<th><input type="checkbox" aria-label="Select all visible rules" checked={all} onChange={()=>select(all?[]:rows.map(x=>x.rule.id))}/></th>}
        {columns.map(([key,label])=><th key={key} aria-sort={draft||key!==sort.key?'none':sort.ascending?'ascending':'descending'}>
          {draft?label:<button className="rt-sort" onClick={()=>sortBy(key)}>{label} <span aria-hidden="true">{key!==sort.key?'↕':sort.ascending?'↑':'↓'}</span></button>}
        </th>)}
        {!readOnly&&<th aria-label="Actions"/>}
      </tr></thead>
      <tbody>{rows.map(({rule,name,category,vendor,details,account,direction,applies},i)=>{
        const id=rule.id,checked=selected.includes(id)
        return <Fragment key={id}><tr className={checked?'rt-selected':''}>
          {!readOnly&&<td><input type="checkbox" aria-label={'Select '+name} checked={checked} onChange={()=>select(checked?selected.filter(x=>x!==id):[...selected,id])}/></td>}
          <td>{draft||readOnly?name:<button className="rt-name" onClick={()=>edit(rule)}>{name}</button>}</td>
          <td>{category}{vendor&&<small>{vendor}</small>}</td>
          <td>{details}</td><td>{account}</td><td><span className={'rt-tag '+direction}>{applies}</span></td>
          {!readOnly&&<td>{draft?<div className="rt-move">
            <button disabled={busy||changed||!i} aria-label={'Move up '+name} onClick={()=>move([id],i-1)}>↑</button>
            <button disabled={busy||changed||i===order.length-1} aria-label={'Move down '+name} onClick={()=>move([id],i+1)}>↓</button>
          </div>:<button aria-label={'Actions for '+name} aria-expanded={menu===id} onClick={()=>setMenu(menu===id?null:id)}>•••</button>}</td>}
        </tr>
        {!readOnly&&!draft&&menu===id&&<tr><td colSpan={7}>
        <div className="rt-actions"><span>{rule.applyToExisting||!rule.createdDate?'Past and future posted matches':'From '+rule.createdDate}</span>
        <button onClick={()=>edit(rule)}>Edit rule</button><button onClick={()=>{select([rule.id]);begin()}}>Change priority</button></div>
      </td></tr>}</Fragment>
      })}</tbody></table>
      {!rows.length&&<p>{rules.length?'No rules match this search.':'No saved rules yet.'}</p>}
    </div>
  </section>
}
