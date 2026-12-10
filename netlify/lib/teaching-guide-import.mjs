import {getStore,preview} from './scoped-store.mjs'
import {readTeachingGuide} from './onedrive-targets.mjs'

const root=(process.env.BREVITY_HOUSEHOLD_ID||'lslj-family')+'/sermons/'
const directory=root+'teaching-guides/'
const repository=()=>getStore({name:'brevity-sermon-repository',consistency:'strong',siteID:process.env.NETLIFY_SITE_ID,token:process.env.NETLIFY_TOKEN})
const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'})

export function latestDueService(now){
  const parts=Object.fromEntries(eastern.formatToParts(now).map(p=>[p.type,p.value]))
  const date=new Date(parts.year+'-'+parts.month+'-'+parts.day+'T12:00:00Z')
  for(let days=0;days<7;days++){
    const weekday=date.getUTCDay(),due=weekday===0?12:weekday===3?23:null
    if(due!==null&&(days>0||Number(parts.hour)>=due))return date.toISOString().slice(0,10)
    date.setUTCDate(date.getUTCDate()-1)
  }
}

export async function importDueGuide(now=new Date(),store=repository(),readGuide=readTeachingGuide){
  if(preview)throw Error('OneDrive imports run in production.')
  const date=latestDueService(now),id='teaching-guide-'+date,key=directory+id
  const existing=await store.get(key,{type:'json'})
  if(existing)return {state:'imported',document:existing}
  const file=await readGuide(date)
  if(!file)return {state:'waiting',serviceDate:date}
  const title=file.name.slice(10).replace(/^[\s_-]+|[\s_-]+sermon[\s_-]+teaching[\s_-]+guide\.docx$/gi,'').replaceAll('_',' ')
  const document={id,title:title||'Sermon Teaching Guide',sermonDate:date,serviceType:'Teaching Guide',fileNames:{docx:file.name},files:{docx:'/.netlify/functions/sermon-documents?id='+id+'&format=docx'}}
  await store.set(root+id+'/sermon.docx',file.bytes,{onlyIfNew:true})
  await store.setJSON(key,document,{onlyIfNew:true})
  return {state:'imported',document}
}

export async function listTeachingGuides(store){
  const {blobs}=await store.list({prefix:directory})
  return (await Promise.all(blobs.map(b=>store.get(b.key,{type:'json'})))).filter(Boolean).sort((a,b)=>b.sermonDate.localeCompare(a.sermonDate))
}
