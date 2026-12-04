// Values follow the visible bank ledger, including signed cash movement.
// Sort source records before pagination; selection always stays keyed by ID.
export const BANK_TRANSACTION_SORT_OPTIONS=Object.freeze([
 {key:'date',label:'Date',value:row=>row.date||row.start||null},
 {key:'description',label:'Description',value:row=>row.name||row.description||row.originalStatement||''},
 {key:'category',label:'Category',value:row=>row.category||row.cat||'Uncategorized'},
 {key:'vendor',label:'Vendor',value:row=>row.vendorId?row.vendorName||'Assigned':null},
 {key:'amount',label:'Amount',value:row=>row.amount!=null&&row.amount!==''&&Number.isFinite(Number(row.amount))?-Number(row.amount):null},
 {key:'status',label:'Status',value:row=>row.pending?'Pending':'Posted'},
])
