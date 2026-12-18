import { readCachedRecord } from './household/bankCache.js'
import {landingView} from './homehq/landingView.js'
import {PageActionsContext} from './PageActions.jsx'
import CompletionSignoffs from './notifications/CompletionSignoffs.jsx'
import MeetingHub from './meetings/MeetingHub.jsx'
import {useMeetingSession,openMeetingHistory} from './meetings/meetingSession.js'
import { getHouseholdTimeLabel } from './finance/financeTime.js'
import {PROJECT_OPEN_EVENT} from './homehq/projectNavigation.js'
import {configuredPillars,resolveModules} from './modules/configuration.js'
import ModuleWorkspace from './modules/ModuleWorkspace.jsx'
import {requestAssistantConversation} from './assistant/actionEvents.js'
import {PILLARS} from './modules/catalog.js'
import {VENDOR_OPEN_EVENT} from './finance/vendorApi.js'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { HouseholdAccounts, HouseholdLogin, useHouseholdAuth } from './household/HouseholdAuth.jsx'
import { initialsForMember } from './household/memberProfile.js'
import { APP_REFRESH_STARTED_EVENT, refreshApplicationData } from './household/appRefresh.js'
import { startIncludedBankSync } from './finance/includedBankSync.js'
import { refreshFinanceData } from './finance/financeRefresh.js'
import { startSharedStateSync, syncSharedState } from './household/sharedState.js'
import BrevityAssistant from './assistant/BrevityAssistant.jsx'
import { getActionMode } from './assistant/assistantApi.js'
import SermonDeviceRescue from './household/SermonDeviceRescue.jsx'
import { popNavigationLocation, pushNavigationLocation } from './navigationHistory.js'
import './household/Readability.css'
import './AppDeferred.css'
import LifeHome, { HouseholdHome } from './homehq/LifeHome.jsx'
import WorkspaceNavigation from './homehq/WorkspaceNavigation.jsx'

const HouseholdArchive = lazy(() => import('./history/HouseholdArchive.jsx'))
const Enhancements = lazy(() => import('./enhancements/Enhancements.jsx'))
const HealthCare = lazy(() => import('./health/HealthCare.jsx'))
const HealthConnections = lazy(() => import('./health/HealthConnections.jsx'))
const HouseholdToday = lazy(() => import('./household/HouseholdToday.jsx'))
const FamilyCalendar = lazy(() => import('./family/FamilyCalendar.jsx'))
const PillarAnalysis = lazy(() => import('./household/PillarAnalysis.jsx'))
const FinancePlanner = lazy(() => import('./finance/FinancePlanner.jsx'))
const HomeHQ = lazy(() => import('./homehq/HomeHQ.jsx'))
const GroceryList = lazy(() => import('./household/GroceryList.jsx'))
const MealPlanner = lazy(() => import('./meals/MealPlanner.jsx'))
const EstateWorkspace = lazy(() => import('./estate/EstateWorkspace.jsx'))
const HouseholdMaintenance = lazy(() => import('./household/HouseholdMaintenance.jsx'))
const HouseholdPerformanceIntelligence = lazy(() => import('./household/HouseholdPerformanceIntelligence.jsx'))
const OperatingPracticesWorkspace = lazy(() => import('./household/OperatingPractices.jsx'))
const PracticeContextBar = lazy(() => import('./household/OperatingPractices.jsx').then(module => ({default:module.PracticeContextBar})))
const RevelationVault = lazy(() => import('./ministry/RevelationVault.jsx'))
const SermonWorkspace = lazy(() => import('./ministry/SermonWorkspace.jsx'))



const FINANCE_VIEWS = new Set(['accounting','dashboard','daily-alignment','scenario-modeling','transactions','calendar','spending-review','accounts','debts','vendors','budget','recurring','reporting'])
// Only phones use a dismissible drawer. Tablets retain the user's explicit
// sidebar preference across navigation, rotation, and reloads.
const MOBILE_NAVIGATION_QUERY = '(max-width: 640px), (max-width: 960px) and (max-height: 500px) and (orientation: landscape)'
const SIDEBAR_STATE_KEY = 'brevity_sidebar_state'
const isCompactNavigation = () => typeof window !== 'undefined' && window.matchMedia(MOBILE_NAVIGATION_QUERY).matches
const savedDesktopSidebarState = () => {
  if(typeof window === 'undefined')return true
  const saved=localStorage.getItem(SIDEBAR_STATE_KEY)
  return saved ? saved === 'expanded' : !window.matchMedia('(max-width: 1180px)').matches
}
const initialSidebarExpanded = () => !isCompactNavigation() && savedDesktopSidebarState()
const EXTERNAL_SITES = {
  'live-intentional': { title:'Live Intentional', description:'Legacy planning reference — use Brevity Schedule and Policies & Practices for current household commitments.', url:'https://liveintentional.netlify.app/', icon:'ti-compass', embed:true },
  'apostolic-sermon-builder': { title:'Apostolic Sermon Builder', description:'Account-synchronized sermon preparation and ministry resources', url:'/apostolic-builder/', icon:'ti-book-2', embed:true },
}
const DIVIDER_BEFORE = new Set([1,3,4,6])

function navigationLabel(pillarId, viewId) {
  if (viewId === 'home') return 'Home'
  if (viewId === 'today') return 'Today'
  if (viewId === 'enhancements') return 'Enhancements'
  if (viewId === 'settings') return 'Settings'
  const pillar = PILLARS.find(item => item.id === pillarId)
  if (viewId === 'pillar-analysis') return pillar ? `${pillar.label} overview` : 'Pillar overview'
  return pillar?.items.find(item => item.id === viewId)?.label || pillar?.label || 'Previous screen'
}

function ExternalSiteView({ title, description, url, icon, embed, currentMember, onOpenWorkspace, onOpenVault }) {
  const frameRef=useRef(null)
  const targetOrigin=useMemo(()=>{try{return new URL(url,window.location.href).origin}catch{return''}},[url])
  const sendMember=()=>{if(embed&&currentMember&&targetOrigin)frameRef.current?.contentWindow?.postMessage({type:'brevity-authenticated-member',member:currentMember},targetOrigin)}
  useEffect(()=>{
    if(!embed||!currentMember||!targetOrigin)return
    const receive=event=>{if(event.origin!==targetOrigin||event.source!==frameRef.current?.contentWindow)return;if(event.data?.type==='live-intentional-ready')sendMember();if(url==='/apostolic-builder/'&&event.data?.type==='brevity-open-sermon-workspace')onOpenWorkspace?.()}
    window.addEventListener('message',receive)
    return()=>window.removeEventListener('message',receive)
  },[embed,currentMember,targetOrigin,url,onOpenWorkspace])
  return <section className="external-site-view" aria-label={title}><header className="external-site-toolbar"><div><p className="external-site-eyebrow">Connected application</p><h1>{title}</h1><p className="external-site-description">{description}</p></div>{url==='/apostolic-builder/'&&<button className="external-site-open" onClick={onOpenVault}>Revelation Vault</button>}<a className="external-site-open" href={url} target="_blank" rel="noreferrer">Open full screen <i className="ti ti-external-link" aria-hidden="true" /></a></header>{embed?<iframe ref={frameRef} onLoad={sendMember} className="external-site-frame" src={url} title={title} loading="eager" referrerPolicy="strict-origin-when-cross-origin" allow="clipboard-read; clipboard-write" />:<div className="external-site-fallback"><div className="external-site-fallback-icon"><i className={`ti ${icon}`} aria-hidden="true" /></div><h2>{title} is connected</h2><p>{title} currently blocks secure in-app display. Open it below while its hosting security setting is updated.</p><a className="external-site-launch" href={url} target="_blank" rel="noreferrer">Launch {title} <i className="ti ti-arrow-up-right" aria-hidden="true" /></a></div>}</section>
}

function SettingsPage({ currentMember, role, theme, onThemeChange, onSignOut, onOpenArchive }) {
  const card={background:'var(--glass)',border:'1px solid var(--glass-border)',borderRadius:16,padding:'24px 28px',marginBottom:12}
  const title={fontSize:15,fontWeight:600,color:'var(--white)',margin:0}
  const sub={fontSize:13,color:'var(--muted)',margin:'4px 0 0',lineHeight:1.5}
  const badge={fontSize:11,padding:'4px 10px',borderRadius:10,background:'rgba(197,164,109,.12)',border:'1px solid rgba(197,164,109,.22)',color:'var(--gold)'}
  const label={fontSize:11,letterSpacing:'.1em',textTransform:'uppercase',color:'var(--gold)',margin:'28px 0 14px',display:'block',fontWeight:600}
  const isAdministrator=role==='admin'
  const backupKeys=['brevity_finance_debts_v1','lslj_finance_v9','plaid_actuals_cache','lslj_budget_v1','lslj_actuals_v1','lslj_tx_overrides_v1','lslj_tx_rules_v1','brevity_finance_categories_v1','brevity_finance_scenarios_v1','fp_goals','homehq_items_v1','family_calendar_events_v1','brevity_daily_financial_alignment_v1','brevity_finance_meetings_v1','brevity_household_maintenance_v1','brevity_household_schedule_v1']
  const handleExport=()=>{if(!isAdministrator)return;const data={format:'brevity-recovery-cache',schemaVersion:2,scope:'local-recovery-cache',exportedAt:new Date().toISOString(),records:{}};backupKeys.forEach(k=>{const raw=readCachedRecord(localStorage, k);if(raw!=null){try{data.records[k]=JSON.parse(raw)}catch{data.records[k]=raw}}});const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`brevity-recovery-cache-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(a.href)}
  return <div className="settings-page" style={{maxWidth:820,margin:'0 auto',padding:'48px 32px'}}>
    <h1 style={{fontFamily:'var(--font-serif)',fontSize:42,fontWeight:400,color:'var(--white)',margin:'0 0 8px'}}>Settings</h1>
    <p style={{color:'var(--muted)',fontSize:15,margin:'0 0 32px'}}>Review household accounts, shared data, and integration status.</p>
    <details className="settings-history" style={card}><summary style={{...title,cursor:'pointer'}}>Archive &amp; History</summary><p style={sub}>Browse saved household records, meeting history, recordings, and approved changes.</p><div style={{display:'flex',gap:12,flexWrap:'wrap',marginTop:16}}><button type="button" className="settings-action-button" onClick={openMeetingHistory}>Meeting History</button><button type="button" className="settings-action-button" onClick={onOpenArchive}>Browse archive history</button></div></details>
    {['Larry','Terica'].includes(currentMember)&&<details style={card}><summary style={{...title,cursor:'pointer'}}>Pending approvals</summary><p style={sub}>Review completed work waiting for your sign-off.</p><CompletionSignoffs currentMember={currentMember} compact/></details>}
    <span style={label}>Household Identity</span>
    <div style={card}><div className="settings-card-row" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:20,marginBottom:18}}><div className="settings-profile-summary"><div className="sidebar-user-avatar" aria-hidden="true">{initialsForMember(currentMember)}</div><div><p style={title}>{currentMember}</p><p style={sub}>Signed-in household profile</p></div></div><span style={badge}>{role === 'admin' ? 'Administrator' : 'Member'}</span></div><HouseholdAccounts sessionMember={currentMember} role={role}/></div>
    <span style={label}>Preferences</span>
    <div style={card} className="settings-preferences"><div className="settings-preference-row"><div><p style={title}>Appearance</p><p style={sub}>Choose the display mode that is most comfortable for you.</p></div><button type="button" className="settings-action-button" onClick={onThemeChange}><i className={`ti ${theme==='dark'?'ti-sun':'ti-moon'}`} aria-hidden="true"/>{theme==='dark'?'Use Light Mode':'Use Dark Mode'}</button></div><div className="settings-preference-row"><div><p style={title}>Account session</p><p style={sub}>Sign out of {currentMember}'s Brevity profile on this device.</p></div><button type="button" className="settings-action-button settings-action-button--danger" onClick={onSignOut}><i className="ti ti-logout" aria-hidden="true"/>Sign Out</button></div></div>
    <span style={label}>Data</span>
    <div style={card}><div className="settings-card-row" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:20}}><div><p style={title}>Local Recovery Cache</p><p style={sub}>Brevity's authenticated household service is authoritative for synchronized household records. Administrator export remains available for safekeeping. Restore is unavailable until a complete recovery can require Action Mode review, permission enforcement, exact-version checks, Audit History, and safe Undo.</p></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{isAdministrator?<button type="button" onClick={handleExport} style={{padding:'9px 18px',borderRadius:10,background:'rgba(197,164,109,.1)',border:'1px solid rgba(197,164,109,.25)',color:'var(--gold)',fontSize:13,cursor:'pointer'}}>Export Recovery Cache</button>:<span style={badge}>Export: administrator only</span>}<button type="button" disabled title="Recovery restore is unavailable until it supports reviewed, version-protected changes with Audit History and safe Undo." style={{padding:'9px 18px',borderRadius:10,background:'rgba(255,255,255,.03)',border:'1px solid rgba(255,255,255,.08)',color:'var(--muted)',fontSize:13,cursor:'not-allowed',opacity:.7}}>Restore Recovery Cache unavailable</button></div></div></div>
    <div style={card}><p style={title}>Household modules</p><p style={sub}>Ask Brevity to rename, reorder, hide or enable modules, or add a custom notes workspace. Changes are reviewed by a household administrator. Hiding a module preserves its records and does not change data permissions.</p><button type="button" onClick={()=>requestAssistantConversation('Show my household module configuration and help me customize it.')} style={{color:'var(--gold)',background:'transparent',border:'1px solid var(--gold)',padding:10,borderRadius:10}}>Customize with Brevity</button></div><SermonDeviceRescue/>
    <span style={label}>Integrations</span>
    <div style={card}><p style={title}>Brevity AI + Apple Calendar</p><p style={sub}>AI analysis and calendar credentials remain server-protected. Household sign-in is separate from Apple/OpenAI credentials.</p></div>
  </div>
}

function AuthLoading() {
  return <div className="household-auth-page"><div className="household-auth-card"><img src="/brevity-logo.png" alt="Brevity" className="household-auth-logo"/><p className="household-auth-kicker">Household Operating System</p><h1>Loading Brevity…</h1></div></div>
}

export default function App() {
  const meetingSession=useMeetingSession()
  const auth = useHouseholdAuth()
  const [moduleConfiguration,setModuleConfiguration]=useState([]),[moduleRevision,setModuleRevision]=useState(0)
  const visiblePillars=useMemo(()=>configuredPillars(moduleConfiguration),[moduleConfiguration])
  const modules=useMemo(()=>resolveModules(moduleConfiguration),[moduleConfiguration])
  useEffect(()=>{if(!auth.authenticated)return;let current=true;fetch('/.netlify/functions/brevity-modules',{credentials:'include'}).then(async response=>{if(!response.ok)throw Error('Module settings unavailable');return response.json()}).then(data=>{if(current)setModuleConfiguration(data.configuration||[])}).catch(()=>{});return()=>{current=false}},[auth.authenticated,auth.member,moduleRevision])

  const [workspaceSermonId,setWorkspaceSermonId]=useState(null)
  const [expandedPillar,setExpandedPillar]=useState(null)
  const [todayDate,setTodayDate]=useState('')
  const [viewedPlanDate,setViewedPlanDate]=useState('')
  const [todayNavigationTarget,setTodayNavigationTarget]=useState(null)
  const [activeView,setActiveView]=useState(()=>landingView(window.location.search))
  const [activePillar,setActivePillar]=useState('')
  const [pageActionsTarget,setPageActionsTarget]=useState(null)
  const [archiveOpen,setArchiveOpen]=useState(false)
  useEffect(()=>setArchiveOpen(false),[activeView,activePillar,auth.member])
  const [navigationHistory,setNavigationHistory]=useState([])
  useEffect(()=>{
    if(!auth.authenticated||!auth.member)return
    setActiveView(landingView(window.location.search));setActivePillar('');setExpandedPillar(null);setNavigationHistory([])
  },[auth.authenticated,auth.member])
  const appMainRef=useRef(null)
  const [theme,setTheme]=useState(()=>localStorage.getItem('brevity_theme')||'dark')
  const [sidebarExpanded,setSidebarExpanded]=useState(initialSidebarExpanded)
  const [refreshState,setRefreshState]=useState({status:'idle',message:'',issues:[],expanded:false})
  const [sharedReady,setSharedReady]=useState(false)
  const [actionPermissionState,setActionPermissionState]=useState({status:'loading',member:'',permissions:null,error:''})
  const [actionPermissionRevision,setActionPermissionRevision]=useState(0)
  const [practiceLocation,setPracticeLocation]=useState({date:'',tab:'daily'})
  const [vendorDestination,setVendorDestination]=useState('')
  const [projectDestination,setProjectDestination]=useState('')
  const [operationsWorkspace,setOperationsWorkspace]=useState('operations')

  const clearRecoveredHouseholdSyncWarning=()=>setRefreshState(current=>{
    if(!current.issues?.some(issue=>issue.id==='household-sync'))return current
    const issues=current.issues.filter(issue=>issue.id!=='household-sync')
    if(issues.length)return {...current,status:'warning',message:`Refresh completed with ${issues.length} integration item${issues.length===1?'':'s'} needing attention.`,issues,expanded:current.expanded}
    return {status:'ready',message:`Household synchronization restored at ${getHouseholdTimeLabel(new Date())}.`,issues:[],expanded:false}
  })
  const clearRecoveredFinanceWarning=()=>setRefreshState(current=>{
    if(!current.issues?.some(issue=>issue.source==='Finance & Plaid'))return current
    const issues=current.issues.filter(issue=>issue.source!=='Finance & Plaid')
    if(issues.length)return {...current,status:'warning',message:`Refresh completed with ${issues.length} integration item${issues.length===1?'':'s'} needing attention.`,issues,expanded:current.expanded}
    return {status:'ready',message:`Finance synchronization restored at ${getHouseholdTimeLabel(new Date())}.`,issues:[],expanded:false}
  })

  const refreshAll=(member,{requestBankUpdate=false}={})=>{
    const financeReadOnly=auth.role!=='admin'
    const shouldRequestBankUpdate=requestBankUpdate&&!financeReadOnly
    setRefreshState({status:'loading',message:shouldRequestBankUpdate?'Requesting the latest transactions from your bank…':'Refreshing bank data, Family Calendar, and Today…',issues:[],expanded:false})
    return refreshApplicationData({currentMember:member,requestBankUpdate:shouldRequestBankUpdate,financeReadOnly})
      .then(detail=>{
        const issues=detail.issues||[]
        const bankPending=detail.finance?.transactionRefresh?.stillProcessing
        const message=issues.length
          ? `Refresh completed with ${issues.length} integration item${issues.length===1?'':'s'} needing attention.`
          : detail.bankRefresh?.status==='preserved'
            ? 'Calendar, Today, and transactions refreshed. The last verified bank balance remains visible while Brevity retries the institution automatically.'
          : bankPending
            ? 'The bank accepted the update request. Brevity will show new transactions as soon as Plaid makes them available; refresh again shortly if they are still pending.'
            : `All Brevity data refreshed at ${getHouseholdTimeLabel(new Date(detail.refreshedAt))}.`
        setRefreshState({status:issues.length?'warning':'ready',message,issues,expanded:false})
        return detail
      })
      .catch(error=>{setRefreshState({status:'error',message:error.message||'Brevity refresh failed.',issues:[],expanded:false});throw error})
  }

  useEffect(()=>{document.documentElement.setAttribute('data-theme',theme);localStorage.setItem('brevity_theme',theme)},[theme])
  useEffect(()=>{
    const handleRefreshStarted=event=>setRefreshState({
      status:'loading',
      message:event.detail?.bankUpdateRequested?'Refreshing bank balances and transactions…':'Refreshing Family Calendar and Today…',
      issues:[],
      expanded:false,
    })
    window.addEventListener(APP_REFRESH_STARTED_EVENT,handleRefreshStarted)
    return()=>window.removeEventListener(APP_REFRESH_STARTED_EVENT,handleRefreshStarted)
  },[])
  useEffect(()=>{
    const query=window.matchMedia(MOBILE_NAVIGATION_QUERY)
    const handleNavigationModeChange=event=>setSidebarExpanded(event.matches?false:savedDesktopSidebarState())
    query.addEventListener?.('change',handleNavigationModeChange)
    return()=>query.removeEventListener?.('change',handleNavigationModeChange)
  },[])
  useEffect(()=>{
    if(refreshState.status!=='ready')return
    const timer=setTimeout(()=>setRefreshState({status:'idle',message:'',issues:[],expanded:false}),4500)
    return()=>clearTimeout(timer)
  },[refreshState.status])
  useEffect(()=>{
    if(!auth.authenticated||!auth.member)return
    let cancelled=false
    setSharedReady(false)
    syncSharedState()
      .then(result=>{if(result.rejected.length)throw result.rejected[0].reason})
      .catch(error=>setRefreshState({status:'warning',message:error.message||'Household records could not be synchronized. Local changes remain on this device.',issues:[{id:'household-sync',source:'Household Sync',message:error.message||'Household records could not be synchronized.',action:'Retry the refresh. Local changes remain protected on this device.'}],expanded:false}))
      .finally(()=>{
        if(cancelled)return
        setSharedReady(true)
        refreshAll(auth.member).catch(error=>console.error('[Brevity] Startup refresh failed:',error))
      })
    return()=>{cancelled=true}
  },[auth.authenticated,auth.member])
  useEffect(()=>{
    if(!auth.authenticated||!sharedReady)return
    return startIncludedBankSync(()=>refreshFinanceData(window.localStorage,{requestBankUpdate:false,persist:auth.role==='admin'}))
  },[auth.authenticated,auth.role,sharedReady])
  useEffect(()=>{
    if(!auth.authenticated||!sharedReady)return
    return startSharedStateSync({
      onError:error=>setRefreshState({status:'warning',message:error.message||'Household records could not be synchronized. Local changes remain on this device.',issues:[{id:'household-sync',source:'Household Sync',message:error.message||'Household records could not be synchronized.',action:'Retry the refresh. Local changes remain protected on this device.'}],expanded:false}),
      onSuccess:clearRecoveredHouseholdSyncWarning,
    })
  },[auth.authenticated,sharedReady])
  useEffect(()=>{
    window.addEventListener('brevity-finance-sync-recovered',clearRecoveredFinanceWarning)
    return()=>window.removeEventListener('brevity-finance-sync-recovered',clearRecoveredFinanceWarning)
  },[])
  useEffect(()=>{
    if(!auth.authenticated||!auth.member){setActionPermissionState({status:'loading',member:'',permissions:null,error:''});return}
    if(auth.role==='admin'){
      setActionPermissionState({status:'ready',member:auth.member,permissions:{planning:true,calendar:true,projects:true,finance:true},error:''})
      return
    }
    if(!sharedReady){setActionPermissionState({status:'loading',member:auth.member,permissions:null,error:''});return}
    let cancelled=false
    setActionPermissionState({status:'loading',member:auth.member,permissions:null,error:''})
    getActionMode()
      .then(result=>{
        if(cancelled)return
        const permissions=result?.permissions?.[auth.member]
        if(!permissions)throw new Error(`No Action Mode permissions were returned for ${auth.member}.`)
        setActionPermissionState({status:'ready',member:auth.member,permissions,error:''})
      })
      .catch(error=>{
        if(cancelled)return
        setActionPermissionState({status:'error',member:auth.member,permissions:null,error:error.message||'Action Mode permissions could not be verified.'})
      })
    return()=>{cancelled=true}
  },[auth.authenticated,auth.member,auth.role,sharedReady,actionPermissionRevision])

  useEffect(()=>{if(!auth.authenticated||!navigator.serviceWorker)return;navigator.serviceWorker.getRegistration('/').then(registration=>{if(registration?.active?.scriptURL?.endsWith('/brevity-notifications-sw.js'))return registration.update()}).catch(()=>{})},[auth.authenticated])
  useEffect(()=>{if(!auth.authenticated||!sharedReady)return;const open=event=>{setVendorDestination(event.detail?.vendorId||'');navigateTo('finance','vendors')};window.addEventListener(VENDOR_OPEN_EVENT,open);return()=>window.removeEventListener(VENDOR_OPEN_EVENT,open)},[activePillar,activeView,auth.authenticated,sharedReady])
  useEffect(()=>{if(!auth.authenticated||!sharedReady)return;const open=event=>{setProjectDestination(event.detail?.projectId||'');navigateTo('household','property')};window.addEventListener(PROJECT_OPEN_EVENT,open);return()=>window.removeEventListener(PROJECT_OPEN_EVENT,open)},[activePillar,activeView,auth.authenticated,sharedReady])
  if(auth.loading) return <AuthLoading/>
  if(!auth.authenticated) return <HouseholdLogin bootstrapRequired={auth.bootstrapRequired} onLogin={auth.login} onBootstrap={auth.bootstrap} error={auth.error}/>
  if(!sharedReady) return <AuthLoading/>

  const currentMember=auth.member
  const toggleSidebar=()=>{
    const next=!sidebarExpanded
    if(!isCompactNavigation())localStorage.setItem(SIDEBAR_STATE_KEY,next?'expanded':'collapsed')
    setSidebarExpanded(next)
  }
  const handleSidebarPointerUp=event=>{
    event.stopPropagation()
    if(event.pointerType)toggleSidebar()
  }
  const handleSidebarClick=event=>{
    event.stopPropagation()
    if(event.detail===0)toggleSidebar()
  }
  const navigateTo=(pillarId,viewId)=>{
    const current={pillarId:activePillar,viewId:activeView,label:navigationLabel(activePillar,activeView),scrollTop:appMainRef.current?.scrollTop||0}
    const next={pillarId,viewId,label:navigationLabel(pillarId,viewId)}
    setNavigationHistory(history=>pushNavigationLocation(history,current,next))
    setActivePillar(pillarId)
    setActiveView(viewId)
    setExpandedPillar(pillarId||null)
    requestAnimationFrame(()=>{if(appMainRef.current)appMainRef.current.scrollTop=0})
  }
  const returnToPreviousView=()=>{
    const result=popNavigationLocation(navigationHistory)
    if(!result.previous)return
    setNavigationHistory(result.history)
    setActivePillar(result.previous.pillarId)
    setActiveView(result.previous.viewId)
    setExpandedPillar(result.previous.pillarId||null)
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(appMainRef.current)appMainRef.current.scrollTop=result.previous.scrollTop||0}))
  }
  const openPillar=pillarId=>navigateTo(pillarId,'pillar-analysis')
  const handlePillarClick=pillar=>{
    setNavigationHistory([{pillarId:'',viewId:'home',label:'Home',scrollTop:0}])
    setActivePillar(pillar.id);setActiveView('pillar-analysis');setExpandedPillar(pillar.id)
    requestAnimationFrame(()=>{if(appMainRef.current)appMainRef.current.scrollTop=0})
  }
  const navigateFromFinance=viewId=>navigateTo(viewId==='property'?'household':'finance',viewId)
  const openPractices=({date='',tab='daily'}={})=>{setPracticeLocation({date,tab});navigateTo('household','household-practices')}
  const navigatePracticeArea=area=>{
    if(area==='finance')return navigateTo('finance','daily-alignment')
    if(area==='care')return navigateTo('health','health-care')
    if(area==='meals')return navigateTo('health','meal-plan')
    if(area==='calendar')return navigateTo('household','family-calendar')
    setOperationsWorkspace(area==='inventory'?'inventory':'schedule')
    navigateTo('household','household-maintenance')
  }
  const handleRefreshStatus=()=>{setActionPermissionRevision(value=>value+1);return refreshAll(currentMember)}
  const activePillarRecord=visiblePillars.find(pillar=>pillar.id===activePillar)
  const activeItem=activePillarRecord?.items.find(item=>item.id===activeView)
  const assistantPageLabel=activeView==='today'?'Today':activeView==='settings'?'Settings':activeView==='enhancements'?'Enhancements':activeItem?.label||activePillarRecord?.label||activeView
  const canEditPlanning=auth.role==='admin'||(actionPermissionState.status==='ready'&&actionPermissionState.member===currentMember&&actionPermissionState.permissions?.planning===true)
  const canEditProjects=auth.role==='admin'||(actionPermissionState.status==='ready'&&actionPermissionState.member===currentMember&&actionPermissionState.permissions?.projects===true)
  const planningAccessStatus=auth.role==='admin'?'ready':actionPermissionState.member===currentMember?actionPermissionState.status:'loading'
  const handleActionCompleted=async()=>{setModuleRevision(value=>value+1);setActionPermissionRevision(value=>value+1);await syncSharedState();await refreshAll(currentMember).catch(()=>{})}

  const renderContent=()=>{
    const configured=modules.find(item=>item.id===activeView),configuredPillar=modules.find(item=>item.id===activePillar)
    if(configured?.enabled===false||configuredPillar?.enabled===false)return <section style={{padding:24}}><h1>This module is hidden</h1><p>Saved records are preserved. Ask Brevity to enable it again.</p><button onClick={()=>requestAssistantConversation(`Enable the ${configured?.label||configuredPillar?.label} module again.`)}>Ask Brevity</button></section>
    if(activeView.startsWith('custom-')&&configured)return <ModuleWorkspace module={configured} currentMember={currentMember} revision={moduleRevision}/>
    if(activeView==='home')return <LifeHome canViewFinance={auth.role==='admin'} currentMember={currentMember} pillars={visiblePillars} onNavigate={navigateTo} onOpenPillar={openPillar} onOpenHistory={()=>navigateTo('','settings')}/>
    if(activePillar==='household'&&['pillar-analysis','household-manage','household-maintain'].includes(activeView))return <HouseholdHome key={activeView} initialSection={activeView==='household-manage'?'manage':activeView==='household-maintain'?'maintain':'overview'} onNavigate={navigateTo} modules={modules}/>
    if(activeView==='household-supplies')return <Suspense fallback={<div className="app-view-loading">Loading supplies…</div>}><HouseholdMaintenance currentMember={currentMember} canEdit={canEditPlanning} isAdmin={auth.role==='admin'} initialWorkspace="inventory"/></Suspense>

    if(activeView==='today')return <Suspense fallback={<div className="app-view-loading">Loading Today…</div>}><HouseholdToday navigationTarget={todayNavigationTarget} key={todayDate} initialDate={todayDate} onDateChange={setViewedPlanDate} currentMember={currentMember} canEditPlanning={canEditPlanning} planningAccessStatus={planningAccessStatus} isAdministrator={auth.role==='admin'} onOpenPillar={pillarId=>pillarId==='schedule'?navigateTo('household','household-schedule'):pillarId==='maintenance'?navigateTo('household','malbec-estate'):pillarId==='health'?navigateTo('health','health-care'):pillarId==='household'?navigateTo('household','household-maintenance'):openPillar(pillarId)} onOpenMealPlan={()=>navigateTo('health','meal-plan')} onOpenCalendar={()=>navigateTo('household','family-calendar')} onOpenIntelligence={()=>navigateTo('household','household-intelligence')} onOpenPractices={openPractices} onNavigatePracticeArea={navigatePracticeArea}/></Suspense>
    if(activeView==='household-practices')return <Suspense fallback={<div className="app-view-loading">Loading Policies &amp; Practices…</div>}><OperatingPracticesWorkspace currentMember={currentMember} canEditPlanning={canEditPlanning} initialDate={practiceLocation.date} initialTab={practiceLocation.tab} onNavigate={navigatePracticeArea}/></Suspense>
    if(activeView==='health-care')return <Suspense fallback={<div className="app-view-loading">Loading Health…</div>}><HealthCare currentMember={currentMember} isAdmin={auth.role==='admin'} onOpenCalendar={()=>navigateTo('household','family-calendar')}/></Suspense>
    if(activeView==='health-connections')return <Suspense fallback={<div className="app-view-loading">Loading health connections…</div>}><HealthConnections key={currentMember} currentMember={currentMember}/></Suspense>
    if(activeView==='enhancements')return <Suspense fallback={<div className="app-view-loading">Loading Enhancements…</div>}><Enhancements key={currentMember} currentMember={currentMember}/></Suspense>
    if(activeView==='settings')return <SettingsPage currentMember={currentMember} role={auth.role} theme={theme} onThemeChange={()=>setTheme(value=>value==='dark'?'light':'dark')} onSignOut={auth.logout} onOpenArchive={()=>setArchiveOpen(true)}/>
    if(activeView==='property')return <Suspense fallback={<div className="app-view-loading">Loading Projects…</div>}><HomeHQ readOnly={!canEditProjects} canDelete={auth.role==='admin'} currentMember={currentMember} initialProjectId={projectDestination} canPublishCalendar={auth.role==='admin'||(actionPermissionState.status==='ready'&&actionPermissionState.permissions?.calendar===true)}/></Suspense>
    if(activeView==='household-schedule')return <Suspense fallback={<div className="app-view-loading">Loading Schedule &amp; Routines…</div>}><HouseholdMaintenance key="routine-workspace" currentMember={currentMember} canEdit={canEditPlanning} isAdmin={auth.role==='admin'} initialWorkspace="routines"/></Suspense>
    if(activeView==='household-maintenance')return <Suspense fallback={<div className="app-view-loading">Loading Household Operations…</div>}><HouseholdMaintenance currentMember={currentMember} canEdit={canEditPlanning} isAdmin={auth.role==='admin'} initialWorkspace={operationsWorkspace}/></Suspense>
    if(activeView==='household-intelligence')return <Suspense fallback={<div className="app-view-loading">Loading Household Intelligence…</div>}><HouseholdPerformanceIntelligence currentMember={currentMember} isAdministrator={auth.role==='admin'}/></Suspense>
    if(activeView==='malbec-estate')return <Suspense fallback={<div className="app-view-loading">Loading Malbec Estate…</div>}><EstateWorkspace role={auth.role}/></Suspense>
    if(activeView==='family-calendar')return <Suspense fallback={<div className="app-view-loading">Loading Family Calendar…</div>}><FamilyCalendar onOpenDay={date=>{setTodayDate(date);navigateTo('','today')}} currentMember="Family" title="Family Calendar" subtitle="Choose Family, individual calendars, or All household commitments"/></Suspense>
    if(activeView==='grocery-list')return <Suspense fallback={<div className="app-view-loading">Loading Grocery List…</div>}><GroceryList key={currentMember}/></Suspense>
    if(activeView==='meal-plan')return <Suspense fallback={<div className="app-view-loading">Loading Meal Plan…</div>}><MealPlanner currentMember={currentMember} canEditPlanning={canEditPlanning} onOpenGroceryList={()=>navigateTo('household','grocery-list')}/></Suspense>
    if(activeView==='revelation-vault')return <Suspense fallback={<div className="app-view-loading">Opening Revelation Vault…</div>}><RevelationVault key={currentMember} currentMember={currentMember} role={auth.role} onOpenWorkspace={id=>{setWorkspaceSermonId(id);navigateTo('ministry','sermon-workspace')}}/></Suspense>
    if(activeView==='sermon-workspace')return <Suspense fallback={<div className="app-view-loading">Loading Sermon Workspace…</div>}><SermonWorkspace key={`${currentMember}:${workspaceSermonId||''}`} currentMember={currentMember} role={auth.role} initialSermonId={workspaceSermonId}/></Suspense>
    if(EXTERNAL_SITES[activeView])return <ExternalSiteView {...EXTERNAL_SITES[activeView]} currentMember={currentMember} onOpenWorkspace={()=>navigateTo('ministry','sermon-workspace')} onOpenVault={()=>navigateTo('ministry','revelation-vault')}/>
    if((FINANCE_VIEWS.has(activeView)||activeView==='pillar-analysis')&&activePillar==='finance')return <Suspense fallback={<div className="app-view-loading">Loading Finance…</div>}><div className="finance-access-shell">{auth.role!=='admin'&&<section className="finance-read-only-notice" role="status"><i className="ti ti-lock" aria-hidden="true"/><div><strong>Financial records are read-only for {currentMember}</strong><span>{canEditPlanning?'Your planning access still allows reviewed edits to Finance Meeting narrative, saved notes, transcripts, and ordinary commitments. ':''}Financial corrections, forecasts, budgets, transactions, financial-effect details, and bank administration require the household administrator; bank connection changes are disabled for every member in this release.</span></div></section>}<FinancePlanner initialVendorId={vendorDestination} view={activeView==='pillar-analysis'?'overview':activeView} setView={navigateFromFinance} currentMember={currentMember} readOnly={auth.role!=='admin'} meetingPlanningReadOnly={!canEditPlanning}/></div></Suspense>
    const pillar=visiblePillars.find(p=>p.id===activePillar)
    return pillar?<Suspense fallback={<div className="app-view-loading">Loading {pillar.label} analysis…</div>}><PillarAnalysis pillar={pillar} currentMember={currentMember} onNavigate={navigateTo}/></Suspense>:null
  }

  return <div className="app-shell"><BrevityAssistant selectedDate={activeView==='today'?viewedPlanDate:undefined} key={currentMember} currentMember={currentMember} role={auth.role} activeView={activeView} activePillar={activePillar} pageLabel={assistantPageLabel} onActionCompleted={handleActionCompleted}/><aside id="primary-navigation-drawer" aria-label="Primary navigation" className={`app-sidebar${sidebarExpanded?' is-expanded':''}`}><div className="sidebar-logo"><img src="/brevity-logo.png" alt="Brevity" className="sidebar-brand-logo"/><button type="button" className="sidebar-collapse-toggle" aria-label={sidebarExpanded?'Collapse navigation':'Expand navigation'} title={sidebarExpanded?'Collapse navigation':'Expand navigation'} aria-expanded={sidebarExpanded} aria-controls="primary-navigation-drawer" onPointerUp={handleSidebarPointerUp} onClick={handleSidebarClick}><i className={`ti ti-layout-sidebar-left-${sidebarExpanded?'collapse':'expand'}`} aria-hidden="true"/></button></div><nav className="sidebar-nav"><button type="button" aria-label="Home" title="Home" className={`sidebar-nav-item${activeView==='home'?' active':''}`} onClick={()=>navigateTo('','home')}><i className="ti ti-home-2"/><span>Home</span></button><button type="button" aria-label="Today" title="Today" className={`sidebar-nav-item${activeView==='today'?' active':''}`} onClick={()=>navigateTo('','today')}><i className="ti ti-home-2"/><span>Today</span></button><div className="sidebar-divider"/>{visiblePillars.map((pillar,idx)=>{const isExpanded=expandedPillar===pillar.id;const hasItems=pillar.items.length>0;const isPillarActive=activePillar===pillar.id;return <div key={pillar.id}>{DIVIDER_BEFORE.has(idx)&&<div className="sidebar-divider"/>}<div className="pillar-group"><button type="button" aria-label={pillar.label} title={pillar.label} className={`pillar-header${isPillarActive?' pillar-header--active':''}`} onClick={()=>handlePillarClick(pillar)}><i className={`ti ${pillar.icon}`}/><span className="pillar-label">{pillar.label}</span>{hasItems&&<i className={`ti ti-chevron-${isExpanded?'up':'down'} pillar-chevron`}/>}</button>{hasItems&&isExpanded&&<div className="pillar-items">{pillar.items.map(item=><button type="button" aria-label={item.label} title={item.label} key={`${pillar.id}-${item.id}`} className={`sidebar-nav-item${activePillar===pillar.id&&activeView===item.id?' active':''}`} onClick={()=>navigateTo(pillar.id,item.id)}><i className={`ti ${item.icon}`}/><span>{item.label}</span></button>)}</div>}</div></div>})}</nav><div className="sidebar-footer"><button type="button" aria-label="Enhancements" title="Enhancements" className={`sidebar-nav-item${activeView==='enhancements'?' active':''}`} onClick={()=>navigateTo('','enhancements')}><i className="ti ti-bulb" aria-hidden="true"/><span>Enhancements</span></button><button type="button" aria-label="Open settings" title="Settings" className={`sidebar-settings-button${activeView==='settings'?' active':''}`} onClick={()=>navigateTo('','settings')}><i className="ti ti-settings" aria-hidden="true"/><span>Settings</span><i className="ti ti-chevron-right sidebar-settings-chevron" aria-hidden="true"/></button></div></aside>{sidebarExpanded&&<button type="button" className="mobile-sidebar-backdrop" aria-label="Close navigation" onClick={()=>setSidebarExpanded(false)}/>}<nav className="mobile-app-nav" aria-label="Primary mobile navigation"><button type="button" className={activeView==='home'?'active':''} onClick={()=>navigateTo('','home')}><i className="ti ti-home" aria-hidden="true"/><span>Home</span></button><button type="button" className={activeView==='today'?'active':''} onClick={()=>navigateTo('','today')}><i className="ti ti-home-2" aria-hidden="true"/><span>Today</span></button><button type="button" className={activeView==='family-calendar'?'active':''} onClick={()=>navigateTo('household','family-calendar')}><i className="ti ti-calendar-event" aria-hidden="true"/><span>Calendar</span></button><button type="button" aria-expanded={sidebarExpanded} aria-controls="primary-navigation-drawer" onClick={toggleSidebar}><i className="ti ti-menu-2" aria-hidden="true"/><span>Menu</span></button></nav><main data-life-pillar={activePillar} data-life-view={activeView} ref={appMainRef} className={`app-main${refreshState.expanded?' has-expanded-refresh':''}`}><div className={`app-toolbar${activeView==='today'?' is-today':''}`} style={activeView==='home'&&navigationHistory.length===0&&!Boolean(meetingSession.historyOpen||meetingSession.recording||meetingSession.saving||meetingSession.transcribing)?{display:'none'}:undefined}>{navigationHistory.length>0&&<nav className="app-context-navigation" aria-label="Screen history"><button type="button" onClick={returnToPreviousView} aria-label={`Back to ${navigationHistory.at(-1).label}`}><i className="ti ti-arrow-left" aria-hidden="true"/><span>Back to {navigationHistory.at(-1).label}</span></button></nav>}<div className="today-date-slot" hidden={activeView!=='today'} ref={setTodayNavigationTarget}/><MeetingHub key={currentMember} member={currentMember} compact showControls={Boolean(meetingSession.recording||meetingSession.saving||meetingSession.transcribing)}/><div className="app-page-actions" ref={setPageActionsTarget}/></div>{refreshState.status!=='idle'&&<section className={`app-refresh-status app-refresh-status--${refreshState.status}${refreshState.expanded?' is-expanded':''}`} role="status" aria-live="polite"><div className="app-refresh-status-row"><span>{refreshState.message}</span><div>{refreshState.issues?.length>0&&<button type="button" onClick={()=>setRefreshState(current=>({...current,expanded:!current.expanded}))}>{refreshState.expanded?'Hide details':'View details'}</button>}{refreshState.status!=='loading'&&<button type="button" onClick={handleRefreshStatus}>Refresh all</button>}</div></div>{refreshState.expanded&&refreshState.issues?.length>0&&<div className="app-refresh-issues">{refreshState.issues.map(issue=><article key={issue.id} data-source={issue.source}><strong>{issue.source}</strong><span>{issue.message}</span><small>{issue.action}</small></article>)}</div>}</section>}{['meal-plan','household-maintenance','transactions','budget'].includes(activeView)&&<Suspense fallback={null}><PracticeContextBar area={activeView==='meal-plan'?'meals':activePillar==='finance'?'finance':'schedule'} onOpen={()=>openPractices()}/></Suspense>}{archiveOpen&&<Suspense fallback={<div className="app-view-loading">Loading archive…</div>}><HouseholdArchive key={`${currentMember}:${activePillar}:${activeView}`} contextLabel={activeView==='settings'?'Household history':assistantPageLabel} initialKind={activePillar==='finance'?'finance':['meal-plan','grocery-list'].includes(activeView)?'meals':'day'} initialPillar={activePillar==='finance'||['meal-plan','grocery-list'].includes(activeView)?'':activePillar} onClose={()=>setArchiveOpen(false)}/></Suspense>}<div style={{display:archiveOpen?'none':'contents'}}><WorkspaceNavigation pillar={activePillarRecord} activeView={activeView} onNavigate={navigateTo}/><PageActionsContext.Provider value={pageActionsTarget}>{renderContent()}</PageActionsContext.Provider></div></main></div>
}
