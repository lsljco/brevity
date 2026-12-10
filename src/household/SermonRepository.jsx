import { useEffect, useState } from 'react'
import { archiveSermonDocuments, getOneDriveStatus, getSermonDeviceRescues, listSermonDocuments, ONEDRIVE_REPOSITORY_SHARE_URL } from './sermonFormationApi.js'
import SermonNotesView from './SermonNotesView.jsx'
import './SpiritualFormationStudio.css'

export default function SermonRepository({notes,source}){
  const [documents,setDocuments]=useState([])
  const [recovered,setRecovered]=useState([])
  const [state,setState]=useState('loading')
  const [error,setError]=useState('')
  const [oneDrive,setOneDrive]=useState({loading:true,configured:false,connected:false,connection:null,error:''})
  const [publishState,setPublishState]=useState('idle')
  const [publishMessage,setPublishMessage]=useState('')
  const activeVersion=Number(source?.activeVersion||0)
  const sourceHash=String(source?.sourceHash||'')
  const reviewedActive=Boolean(notes)&&Number.isInteger(activeVersion)&&activeVersion>=1&&/^[a-f0-9]{64}$/.test(sourceHash)

  useEffect(()=>{
    let live=true
    Promise.allSettled([listSermonDocuments(),getOneDriveStatus(),getSermonDeviceRescues()]).then(([repository,cloud,rescues])=>{
      if(!live)return
      if(repository.status==='fulfilled'){setDocuments(repository.value.documents||[]);setState('ready')}else{setError(repository.reason?.message||'Could not load the sermon repository.');setState('error')}
      if(cloud.status==='fulfilled')setOneDrive({...cloud.value,loading:false,error:''})
      else setOneDrive(current=>({...current,loading:false,error:cloud.reason?.message||'Could not check OneDrive.'}))
      if(rescues.status==='fulfilled')setRecovered(rescues.value.sermons||[])
    })
    return()=>{live=false}
  },[])

  const importGuide=async()=>{
    setPublishState('saving');setPublishMessage('')
    try{
      const response=await fetch('/.netlify/functions/sermon-documents?action=import-teaching-guide',{method:'POST',credentials:'include'})
      const result=await response.json()
      if(!response.ok)throw Error(result.error)
      if(result.document)setDocuments(current=>[result.document,...current.filter(item=>item.id!==result.document.id)])
      setPublishMessage(result.document?'Teaching guide available in Repository Files.':'Waiting for the '+result.serviceDate+' teaching guide in OneDrive.')
      setPublishState('ready')
    }catch(err){setPublishState('error');setPublishMessage(err.message)}
  }
  const createCurrent=async()=>{
    if(!reviewedActive){setPublishState('error');setPublishMessage('Review and activate the current sermon before creating repository files.');return}
    setPublishState('saving');setPublishMessage('')
    try{
      const result=await archiveSermonDocuments({activeVersion,sourceHash,includeWord:true})
      const document=result.document
      setDocuments(current=>[document,...current.filter(item=>item.id!==document.id)])
      setPublishMessage(`Created local files from reviewed active-sermon version ${document.activeVersion}. No external files were changed.`)
      setPublishState('ready')
    }catch(err){setPublishState('error');setPublishMessage(err.message||'Could not create the sermon documents.')}
  }
  return <section className="pillar-analysis-section sermon-repository">
    <div className="pillar-analysis-heading"><span>Teaching Repository</span><h2>Permanent Sermon Notes</h2><p>Detailed teaching documents generated from sermon transcripts and retained as Word and PDF files.</p></div>
    <div className="sermon-cloud-panel">
      <div><span>Church Triumphant OneDrive</span><strong>{oneDrive.loading?'Checking OneDrive…':oneDrive.connected?'OneDrive connected':'OneDrive repository'}</strong>{oneDrive.connected&&oneDrive.connection?.account&&<small className="sermon-cloud-ready"><i className="ti ti-cloud-check"/> Connected as {oneDrive.connection.account}</small>}<small><i className="ti ti-lock"/> The reviewed repository folder is available below. Automatic uploads are not enabled; Create local files produces Word and PDF files for review without changing OneDrive.</small>{oneDrive.error&&<small className="sermon-library-error">{oneDrive.error}</small>}{publishMessage&&<small className={publishState==='error'?'sermon-library-error':''}>{publishMessage}</small>}</div>
      <div><span className="sermon-cloud-status"><i className="ti ti-lock"/> Guide imports · Sunday noon and Wednesday 11 PM Eastern</span><button type="button" disabled={publishState==='saving'} onClick={importGuide}>Check for teaching guide</button>{oneDrive.connected&&oneDrive.connection?.folderWebUrl?<a href={oneDrive.connection.folderWebUrl} target="_blank" rel="noreferrer"><i className="ti ti-brand-onedrive"/> Open folder</a>:<a href={ONEDRIVE_REPOSITORY_SHARE_URL} target="_blank" rel="noreferrer"><i className="ti ti-brand-onedrive"/> View repository</a>}{notes&&<button type="button" disabled={publishState==='saving'||!reviewedActive} onClick={createCurrent}><i className={`ti ${publishState==='saving'?'ti-loader-2':'ti-device-floppy'}`}/> {publishState==='saving'?'Creating…':'Create local files'}</button>}</div>
    </div>
    {source?.document&&<div className="sermon-current-downloads"><strong>{source.document.title}</strong><span>{source.document.files?.docx&&<a href={source.document.files.docx}>Download Word</a>}{source.document.files?.pdf&&<a href={source.document.files.pdf}>Download PDF</a>}</span></div>}
    {notes?<details className="sermon-notes-panel" open><summary><span>{notes.documentTitle||notes.title||'Current Teaching'}</span><small>Read detailed notes</small></summary><SermonNotesView notes={notes} sourceHash={sourceHash} documentUrl={source?.document?.files?.docx || documents.find(item=>item.sourceHash===sourceHash && item.activeVersion===activeVersion)?.files?.docx}/></details>:<p className="pillar-analysis-empty">Upload a sermon transcript during Morning Alignment to create the first detailed teaching document.</p>}
    <div className="sermon-library-list"><h3>Repository Files</h3>{state==='loading'&&<p>Loading documents…</p>}{error&&<p className="sermon-library-error">{error}</p>}{state==='ready'&&!documents.length&&<p>No archived documents yet.</p>}{documents.map(document=><article key={document.id}><div><strong>{document.title}</strong><small>{[document.serviceType,document.sermonDate,document.preacherTeacher].filter(Boolean).join(' · ')}</small>{document.oneDrive?.state==='published'&&<small className="sermon-cloud-ready"><i className="ti ti-cloud-check"/> Previously published to OneDrive</small>}</div><span>{document.files?.docx&&<a href={document.files.docx}>Word</a>}{document.files?.pdf&&<a href={document.files.pdf}>PDF</a>}</span></article>)}</div>
    {recovered.length>0&&<div className="sermon-library-list sermon-recovered-list"><h3>Recovered Device Records</h3><p>Exact legacy sermon versions preserved from Apostolic Sermon Builder devices.</p>{recovered.map(record=><article key={record.id}><div><strong>{record.title}</strong><small>{[record.dateLabel,record.hasNotes?'Notes included':null,record.quoteCount?`${record.quoteCount} quotes`:null,record.infographicCount?`${record.infographicCount} infographics`:null].filter(Boolean).join(' · ')}</small>{record.conflictGroup&&<small className="sermon-recovered-conflict"><i className="ti ti-git-compare"/> Conflicting device version preserved</small>}</div><span><a href={record.recordDownload||`/.netlify/functions/sermon-device-rescue?fingerprint=${encodeURIComponent(record.fingerprint)}`}>Original JSON</a></span></article>)}</div>}
  </section>
}
