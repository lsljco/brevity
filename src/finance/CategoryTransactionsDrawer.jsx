import {createPortal} from 'react-dom'
import {useMemo} from 'react'
import {categoryTransactions} from './categoryCatalog.js'
import {useFinanceDialog} from './useFinanceDialog.js'
import SortableFinancialTable from './SortableFinancialTable.jsx'
import {fmtMoney} from './projection.js'

export default function CategoryTransactionsDrawer({name,data,actuals,onClose,backLabel,onEditBankTransaction}) {
 const dialog=useFinanceDialog(true,onClose)
 const records=useMemo(()=>categoryTransactions(name,{catalog:data.categoryCatalog,scheduled:data.transactions,actuals}),[name,data.categoryCatalog,data.transactions,actuals])
 const table=(items,bank)=>{
   const date=row=>bank?row.date:row.start
   const sorted=[...items].sort((a,b)=>String(date(b)||'').localeCompare(String(date(a)||'')))
   return <section><h3>{bank?'Bank transactions':'Scheduled transactions'} ({items.length})</h3>
     {items.length===0?<p>No {bank?'bank':'scheduled'} transactions.</p>:<div className="accounting-table"><SortableFinancialTable aria-label={bank?'Bank transactions':'Scheduled transactions'}>
       <thead><tr><th>{bank?'Date':'Start date'}</th><th>Description</th><th>Account</th><th>Transaction amount</th><th>{bank?'Status':'Frequency'}</th></tr></thead>
       <tbody>{sorted.map((row,index)=>{
         const id=bank?row.accountId:row.acct
         const account=id&&data.accounts.find(a=>a.id===id||a.plaidAccountId===id)
         const amount=Number(row.amount)
         const credit=bank?amount<0:row.type==='income'
         const description=row.name||row.merchant_name||row.originalStatement||'Unnamed transaction'
         return <tr key={row.id||index}><td>{date(row)||'—'}</td><td>{bank&&row.id&&onEditBankTransaction?<button type="button" className="rule-back" aria-label={'Edit '+description} onClick={()=>onEditBankTransaction(row)}>{description}</button>:description}{row.splits?.length>0&&<small> · Split transaction</small>}</td><td>{account?.name||row.accountName||'Unlinked account'}</td><td>{Number.isFinite(amount)?(credit?'+':'−')+fmtMoney(Math.abs(amount)):'—'}</td><td>{bank?(row.pending?'Pending':'Posted'):(row.freq||'Once')}</td></tr>
       })}</tbody></SortableFinancialTable></div>}
   </section>
 }
 return createPortal(<div className="accounting-backdrop"><section ref={dialog} className="accounting-drawer" style={{width:'min(850px, 100%)',overflowWrap:'anywhere'}} role="dialog" aria-modal="true" aria-label={name+' transactions'}>
   <header><h2>{name}</h2><button type="button" onClick={onClose}>{backLabel}</button></header>
   {table(records.actuals,true)}{table(records.scheduled,false)}
 </section></div>,document.body)
}
