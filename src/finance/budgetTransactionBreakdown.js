// Use the same occurrences and bank records used by the budget comparison.
const money = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const byDate = (left,right) => left.date.localeCompare(right.date) || left.label.localeCompare(right.label)

export function budgetTransactionBreakdown({selections,accounts,label,amount,metric='Budget',net=false}){
 const accountNames=new Map(accounts.map(a=>[a.id,a.name]))
 const bankNames=new Map(accounts.map(a=>[a.plaidAccountId,a.name]))
 const planned=[],posted=[],targets=[]
 const directionAmount=(value,row)=>net&&row.direction==='expense'?-value:value
 const accountLabel=(name)=>name||'Unknown account'
 for(const {model,rows} of selections){
  const bank=new Map(model.transactions.map(tx=>[tx.id,tx]))
  for(const row of rows){
   for(const occurrence of row.planned||[]){
    planned.push({label:occurrence.name||row.category,date:occurrence.date,
     meta:[occurrence.date,accountLabel(accountNames.get(occurrence.accountId))].join(' · '),
     amount:directionAmount(occurrence.amount,row)})
   }
   for(const id of row.transactionIds||[]){
    const tx=bank.get(id)
    if(!tx)continue
    posted.push({id,label:tx.name||tx.merchant_name||'Unnamed transaction',date:tx.date,
     meta:[tx.date,accountLabel(bankNames.get(tx.accountId))].join(' · '),
     amount:directionAmount(Math.abs(Number(tx.amount)),row)})
   }
   for(const target of (row.items||[]).filter(item=>item.reviewed)){
    const month=model.from.slice(0,7)
    targets.push({label:target.name,date:month,meta:[month,accountLabel(accountNames.get(target.accountId))].join(' · '),
     amount:directionAmount(target.amount,row)})
   }
  }
 }
 const from=selections[0].model.from
 const end=selections.at(-1).model.end
 const moneyTotal=rows=>money.format(rows.reduce((sum,row)=>sum+Math.round(row.amount*100),0)/100)
 const sections=[
  {label:'Scheduled transactions',summary:moneyTotal(planned),rows:planned.sort(byDate),emptyMessage:'No scheduled transactions for this selection.'},
  {label:'Posted bank transactions',summary:posted.length||selections.every(({model})=>model.available)?moneyTotal(posted):'Unavailable',rows:posted.sort(byDate),emptyMessage:'No posted transactions in the available bank activity for this selection.'},
 ]
 if(targets.length)sections.push({label:'Reviewed budget targets',rows:targets.sort(byDate),emptyMessage:''})
 let note='Scheduled and posted amounts are shown separately. Reviewed targets set the budget when they differ from the schedule.'
 if(selections.some(({model})=>!model.available))note+=' Some actual totals are unavailable. The posted list shows the bank activity available to Brevity.'
 return {label,eyebrow:metric+' · '+from+' to '+end,amount,note,sections}
}
