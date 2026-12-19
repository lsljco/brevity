import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { transactionDescription } from './transactionList.js'
import { fmtMoney } from './projection.js'
import { cashAccountLabel } from './cashDayGroups.js'
import { isTransferTransaction } from './reportingData.js'
import './CashDayGroup.css'

export default function CashDayGroup({ group, accounts=[], date, onEdit, onMatch, status }) {
  const [open,setOpen] = useState(false)
  const account = cashAccountLabel(accounts.find(a=>a.plaidAccountId===group.accountId))
  const direction = group.credit ? 'Credits' : 'Debits'
  const money = amount => (group.credit ? '+' : '−') + fmtMoney(Math.abs(amount))
  const total = money(group.cents/100)
  const title = account.full + ' · ' + new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) + ' · ' + direction
  return <>
    <button type="button" className="cash-posted-group" data-credit={group.credit}
      aria-haspopup="dialog" aria-expanded={open} aria-label={title+' · '+group.rows.length+' posted · '+total}
      title={title} onClick={e=>{e.stopPropagation();setOpen(true)}}>
      <span>{group.rows.length}× {account.short}</span><b>{total}</b>
    </button>
    {open && createPortal(<PostedList {...{group,title,money,onEdit,onMatch,status}} close={()=>setOpen(false)}/>,document.body)}
  </>
}

function PostedList({ group,title,money,onEdit,onMatch,status,close }) {
  const dialog = useRef(null)
  const [search,setSearch] = useState('')
  const [order,setOrder] = useState('')
  useEffect(()=>{
    const el=dialog.current
    el.showModal()
    return ()=>el.close()
  },[])
  const rows=group.rows.filter(tx=>[transactionDescription(tx),tx.name,tx.vendorName,tx.category,tx.amount].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  if(order==='name') rows.sort((a,b)=>transactionDescription(a).localeCompare(transactionDescription(b)))
  else if(order) rows.sort((a,b)=>(Math.abs(a.amount)-Math.abs(b.amount))*(order==='high'?-1:1))
  const cents=rows.reduce((sum,row)=>sum+Math.round(Math.abs(row.amount)*100),0)
  const act=(fn,tx)=>{dialog.current.close();close();fn(tx)}
  return <dialog ref={dialog} className="cash-posted-list" aria-label={title}
    onCancel={close} onClick={e=>{e.stopPropagation();if(e.target===e.currentTarget)close()}}>
    <section>
      <header><strong>{title}</strong><button type="button" aria-label="Close transactions" onClick={close}>×</button></header>
      <div className="cash-posted-tools">
        <input type="search" aria-label="Search posted transactions" placeholder="Search transactions" value={search} onChange={e=>setSearch(e.target.value)}/>
        <select aria-label="Sort posted transactions" value={order} onChange={e=>setOrder(e.target.value)}>
          <option value="">Original order</option><option value="high">Largest first</option><option value="low">Smallest first</option><option value="name">Description A–Z</option>
        </select>
      </div>
      <div className="cash-posted-rows" tabIndex={0} role="region" aria-label="Posted transactions">
        {rows.map(tx=><article key={tx.id}>
          <button type="button" disabled={!onEdit} onClick={()=>act(onEdit,tx)}>
            <span>{transactionDescription(tx) || 'Bank transaction'}</span>
            <b data-credit={group.credit}>{money(tx.amount)}</b>
            <small>{[tx.category || 'Uncategorized',tx.vendorName,isTransferTransaction(tx)?'Transfer':'',status?.(tx)||'Posted'].filter(Boolean).join(' · ')}</small>
          </button>
          {onMatch && <button type="button" onClick={()=>act(onMatch,tx)}>Match to projection</button>}
        </article>)}
        {!rows.length && <p>No matching transactions</p>}
      </div>
      <footer aria-live="polite">{rows.length} of {group.rows.length} posted <b>{search.trim()?'Filtered total':'Total'} {money(cents/100)}</b></footer>
    </section>
  </dialog>
}
