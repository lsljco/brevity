import {prepareBudgetActuals} from './budgetAccountingCategories.js'
import {meetingBudgetActual} from './meetingBudgetActual.js'

const empty=()=>Array(12).fill(0)
const sum=rows=>rows.reduce((a,row)=>a.map((n,i)=>n+row.values[i]),empty())
const compare=(a,b)=>a.label.localeCompare(b.label,'en',{numeric:true,sensitivity:'base'})

export function annualBudget(data,year,asOf){
  const byCategory=new Map(),periods=[]
  const prepared={actuals:prepareBudgetActuals(data)}
  for(let i=0;i<12;i++){
    const month=year+'-'+String(i+1).padStart(2,'0')
    const period=meetingBudgetActual(data,month,asOf,prepared)
    periods.push(period)
    for(const row of period.rows){
      if(row.budget==null)continue
      const id=row.direction+':'+row.category
      if(!byCategory.has(id))byCategory.set(id,{id,label:row.category,direction:row.direction,values:empty(),items:Array(12).fill(null)})
      byCategory.get(id).items[i]=row.items||[]
      byCategory.get(id).values[i]+=Math.round(row.budget*100)
    }
  }
  const sections=['income','expense'].map(direction=>{
    const rows=[...byCategory.values()].filter(r=>r.direction===direction).sort(compare)
    const buckets=new Map()
    for(const row of rows){
      // Use the household initials already present in Accounting category names.
      const initials=direction==='income'&&row.label.match(/^([A-Z]{2})(?:\s*[-–—:]\s*|\s+)/)?.[1]
      const label=initials?initials+' Income':'Other income'
      if(!buckets.has(label))buckets.set(label,[])
      buckets.get(label).push(row)
    }
    const groups=direction==='income'?[...buckets].map(([label,items])=>({id:'group:'+label,label,rows:items,values:sum(items)})).sort(compare):[]
    return {id:direction,label:direction==='income'?'Income':'Expenses',groups,rows,values:sum(rows)}
  })
  return {sections,periods,net:sections[0].values.map((n,i)=>n-sections[1].values[i])}
}
