import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SHARED_STATE_KEYS,
  buildSharedRecord,
  getAcknowledgedSharedStateVersion,
  getSharedStateHealth,
  hashValue,
  installSharedStateWriteThrough,
  persistSharedSourceImport,
  reconcileSharedRecords,
  recoverSharedStorageCapacity,
  setSharedStorageItem,
  shouldUploadSharedWrite,
  startSharedStateSync,
  syncSharedState,
  writeSharedJson,
} from './sharedState.js'

function memoryStorage(values = {}) {
  const data = new Map(Object.entries(values))
  return {
    getItem:key => data.has(String(key)) ? data.get(String(key)) : null,
    setItem:(key, value) => data.set(String(key), String(value)),
    removeItem:key => data.delete(String(key)),
    get length() { return data.size },
    key:index => [...data.keys()][index] ?? null,
    dump:() => Object.fromEntries(data),
  }
}

test('quota recovery removes only reproducible caches before retrying authoritative household state',()=>{
  const protectedFinance='x'.repeat(40)
  const storage=memoryStorage({
    lslj_finance_v9:protectedFinance,
    homehq_items_v1_local_backup_before_cloud:'protected recovery',
    brevity_icloud_calendar_cache_v1:'c'.repeat(80),
    'brevity_pillar_analysis_v8_2026-09-16_finance_larry':'p'.repeat(60),
    brevity_assistant_history_v1_larry:'a'.repeat(50),
  })
  const originalSet=storage.setItem
  storage.setItem=(key,value)=>{
    const current=Object.values(storage.dump()).reduce((sum,item)=>sum+String(item).length,0)
    const prior=String(storage.getItem(key)||'').length
    if(current-prior+String(value).length>180){const error=new Error('The quota has been exceeded.');error.name='QuotaExceededError';throw error}
    originalSet(key,value)
  }
  const result=setSharedStorageItem(storage,'brevity_household_schedule_v1','s'.repeat(70))
  assert.equal(result.recovered,true)
  assert.ok(result.removed.includes('brevity_icloud_calendar_cache_v1'))
  assert.equal(storage.getItem('brevity_household_schedule_v1'),'s'.repeat(70))
  assert.equal(storage.getItem('lslj_finance_v9'),protectedFinance)
  assert.equal(storage.getItem('homehq_items_v1_local_backup_before_cloud'),'protected recovery')
})

test('capacity recovery never removes authoritative records metadata or recovery backups',()=>{
  const storage=memoryStorage({
    brevity_health_alerts_v1:'cache',
    brevity_shared_state_meta_v1:'metadata',
    plaid_actuals_cache:'transactions',
    plaid_actuals_cache_backup:'backup',
  })
  assert.deepEqual(recoverSharedStorageCapacity(storage),['brevity_health_alerts_v1'])
  assert.equal(storage.getItem('brevity_shared_state_meta_v1'),'metadata')
  assert.equal(storage.getItem('plaid_actuals_cache'),'transactions')
  assert.equal(storage.getItem('plaid_actuals_cache_backup'),'backup')
})

function installBrowserGlobals(dispatchEvent = () => {}) {
  const originals = { window:globalThis.window, CustomEvent:globalThis.CustomEvent }
  globalThis.window = { dispatchEvent }
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail }
  }
  return () => {
    if (originals.window === undefined) delete globalThis.window
    else globalThis.window = originals.window
    if (originals.CustomEvent === undefined) delete globalThis.CustomEvent
    else globalThis.CustomEvent = originals.CustomEvent
  }
}

test('server state wins first sync and an unreviewed local value is backed up', () => {
  const storage = memoryStorage({ lslj_finance_v9:'{"local":true}' })
  const remoteValue = '{"remote":true}'
  const result = reconcileSharedRecords(storage, {
    lslj_finance_v9:{ value:remoteValue, hash:hashValue(remoteValue), updatedAt:'2026-09-07T10:00:00.000Z', version:4 },
  })
  assert.equal(storage.getItem('lslj_finance_v9'), remoteValue)
  assert.equal(storage.getItem('lslj_finance_v9_local_backup_before_cloud'), '{"local":true}')
  assert.deepEqual(result.applied, ['lslj_finance_v9'])
  assert.deepEqual(result.uploads, [])
  assert.deepEqual(result.blockedLocal, [])
  assert.equal(JSON.parse(storage.getItem('brevity_shared_state_meta_v1')).lslj_finance_v9.version, 4)
})

test('sync quarantines a local-only shared record without uploading it or repeatedly warning', async () => {
  const value = '[{"id":"local-project"}]'
  const storage = memoryStorage({
    homehq_items_v1:value,
    brevity_shared_state_meta_v1:JSON.stringify({ homehq_items_v1:{ hash:hashValue(value), version:7 } }),
  })
  const originalFetch = globalThis.fetch
  const restore = installBrowserGlobals()
  const requests = []
  globalThis.fetch = async (_url, options = {}) => {
    requests.push(options.method)
    return { ok:true, json:async () => ({ records:{} }) }
  }
  try {
    const result = await syncSharedState(storage)
    assert.deepEqual(requests, ['GET'])
    assert.deepEqual(result.uploads, [])
    assert.deepEqual(result.blockedLocal, ['homehq_items_v1'])
    assert.equal(result.rejected[0].reason.code, 'UNACKNOWLEDGED_LOCAL_STATE')
    assert.equal(storage.getItem('homehq_items_v1_local_backup_before_cloud'), value)
    assert.equal(storage.getItem('homehq_items_v1'), null)
    assert.equal(JSON.parse(storage.getItem('brevity_shared_state_meta_v1')).homehq_items_v1, undefined)
    assert.equal(getSharedStateHealth(storage).status, 'degraded')
    const retry = await syncSharedState(storage)
    assert.deepEqual(retry.blockedLocal, [])
    assert.deepEqual(retry.rejected, [])
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})

test('background shared-state sync reports recovery after a transient failure', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const restore = installBrowserGlobals()
  const storage = memoryStorage()
  let requests = 0
  let errors = 0
  let stop = () => {}
  globalThis.document = { visibilityState:'visible', addEventListener() {}, removeEventListener() {} }
  globalThis.window.addEventListener = () => {}
  globalThis.window.removeEventListener = () => {}
  globalThis.fetch = async () => {
    requests += 1
    if(requests === 1) throw new Error('network timeout')
    return { ok:true, json:async () => ({ records:{} }) }
  }
  try {
    await new Promise((resolve, reject) => {
      const guard = setTimeout(() => reject(new Error('background sync did not recover')), 500)
      stop = startSharedStateSync({
        storage,
        intervalMs:2,
        onError:() => { errors += 1 },
        onSuccess:() => { clearTimeout(guard); stop(); resolve() },
      })
    })
    assert.equal(requests, 2)
    assert.equal(errors, 1)
    assert.equal(getSharedStateHealth(storage).status, 'healthy')
    assert.equal(getSharedStateHealth(storage).lastError, '')
  } finally {
    stop()
    globalThis.fetch = originalFetch
    if(originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
    restore()
  }
})

test('background shared-state sync reports one error for a rejected local record', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const restore = installBrowserGlobals()
  const storage = memoryStorage({ homehq_items_v1:'[{"id":"browser-only"}]' })
  let errors = 0
  let stop = () => {}
  globalThis.document = { visibilityState:'visible', addEventListener() {}, removeEventListener() {} }
  globalThis.window.addEventListener = () => {}
  globalThis.window.removeEventListener = () => {}
  globalThis.fetch = async () => ({ ok:true, json:async () => ({ records:{} }) })
  try {
    await new Promise((resolve, reject) => {
      const guard = setTimeout(() => reject(new Error('background sync did not report the rejected record')), 500)
      stop = startSharedStateSync({
        storage,
        intervalMs:2,
        onError:() => {
          errors += 1
          clearTimeout(guard)
          stop()
          resolve()
        },
      })
    })
    assert.equal(errors, 1)
  } finally {
    stop()
    globalThis.fetch = originalFetch
    if(originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
    restore()
  }
})

test('generic shared JSON writes fail before changing the local or server record', () => {
  const prior = '[{"id":"reviewed"}]'
  const storage = memoryStorage({ homehq_items_v1:prior })
  const result = writeSharedJson(storage, 'homehq_items_v1', [{ id:'bypass' }])
  assert.equal(result.ok, false)
  assert.equal(result.requiresReview, true)
  assert.equal(result.error.code, 'ACTION_REVIEW_REQUIRED')
  assert.equal(result.upload, null)
  assert.equal(storage.getItem('homehq_items_v1'), prior)
  assert.equal(storage.getItem('homehq_items_v1_backup'), null)
  assert.equal(shouldUploadSharedWrite(storage, 'homehq_items_v1', 'anything'), false)
})

test('device-only preferences and category suggestions remain local rather than using household-state writes', () => {
  assert.equal(SHARED_STATE_KEYS.includes('brevity_finance_timeframe_v1'), false)
  assert.equal(SHARED_STATE_KEYS.includes('brevity_finance_categories_v1'), false)
  const storage = memoryStorage()
  const result = writeSharedJson(storage, 'brevity_finance_categories_v1', ['Pet Care'])
  assert.equal(result.ok, true)
  assert.equal(result.localOnly, true)
  assert.equal(storage.getItem('brevity_finance_categories_v1'), '["Pet Care"]')
})

test('the browser storage guard blocks raw shared-key writes but permits unrelated local preferences', () => {
  const originalStorage = globalThis.Storage
  const restore = installBrowserGlobals()
  class FakeStorage {
    constructor() { this.values = new Map() }
    getItem(key) { return this.values.get(String(key)) ?? null }
    setItem(key, value) { this.values.set(String(key), String(value)) }
  }
  globalThis.Storage = FakeStorage
  const storage = new FakeStorage()
  try {
    const stop = installSharedStateWriteThrough({ storage })
    storage.setItem('family_calendar_events_v1', '[{"id":"bypass"}]')
    storage.setItem('brevity_finance_timeframe_v1', '{"preset":"month"}')
    assert.equal(storage.getItem('family_calendar_events_v1'), null)
    assert.equal(storage.getItem('brevity_finance_timeframe_v1'), '{"preset":"month"}')
    assert.equal(getSharedStateHealth(storage).status, 'degraded')
    stop()
  } finally {
    if (originalStorage === undefined) delete globalThis.Storage
    else globalThis.Storage = originalStorage
    restore()
  }
})

test('direct Action version lookup permits only absent or exactly acknowledged records', () => {
  assert.equal(getAcknowledgedSharedStateVersion(memoryStorage(), 'homehq_items_v1'), 0)
  const value = '[{"id":"kitchen"}]'
  const acknowledged = memoryStorage({
    homehq_items_v1:value,
    brevity_shared_state_meta_v1:JSON.stringify({ homehq_items_v1:{ hash:hashValue(value), version:7 } }),
  })
  assert.equal(getAcknowledgedSharedStateVersion(acknowledged, 'homehq_items_v1'), 7)
  const acknowledgedLegacy = memoryStorage({
    homehq_items_v1:value,
    brevity_shared_state_meta_v1:JSON.stringify({ homehq_items_v1:{ hash:hashValue(value), version:0 } }),
  })
  assert.equal(getAcknowledgedSharedStateVersion(acknowledgedLegacy, 'homehq_items_v1'), 0)
  assert.throws(
    () => getAcknowledgedSharedStateVersion(memoryStorage({ homehq_items_v1:value }), 'homehq_items_v1'),
    error => error.code === 'SHARED_STATE_VERSION_UNAVAILABLE' && error.status === 409,
  )
})

test('dirty direct Action state and damaged metadata fail closed', () => {
  const value = '[{"id":"kitchen"}]'
  assert.throws(
    () => getAcknowledgedSharedStateVersion(memoryStorage({
      homehq_items_v1:value,
      brevity_shared_state_meta_v1:JSON.stringify({ homehq_items_v1:{ hash:hashValue('[]'), version:7 } }),
    }), 'homehq_items_v1'),
    error => error.code === 'SHARED_STATE_VERSION_UNAVAILABLE',
  )
  assert.throws(
    () => getAcknowledgedSharedStateVersion(memoryStorage({ homehq_items_v1:value, brevity_shared_state_meta_v1:'{bad' }), 'homehq_items_v1'),
    error => error.code === 'SHARED_STATE_VERSION_UNAVAILABLE',
  )
})

test('source imports are limited to Plaid records and send an explicit validated-ingestion request', async () => {
  const originalFetch = globalThis.fetch
  const restore = installBrowserGlobals()
  const storage = memoryStorage()
  let requestBody
  globalThis.fetch = async (_url, options = {}) => {
    requestBody = JSON.parse(options.body)
    return { ok:true, json:async () => ({ record:{ ...requestBody, version:1, updatedBy:'Larry', source:'plaid' } }) }
  }
  try {
    await assert.rejects(persistSharedSourceImport(storage, 'family_calendar_events_v1', []), /Only Plaid-managed finance source records/)
    const transactions = [{ id:'posted', accountId:'account', name:'AT&T', originalStatement:'ATT', amount:450, date:'2026-09-07', category:'UTILITIES', type:'expense', institution:'Pinnacle', pending:false }]
    const sourceReceipts = [{ cursorIdentity:'item-1', batchId:'a'.repeat(64) }]
    const result = await persistSharedSourceImport(storage, 'plaid_actuals_cache', transactions, { now:'2026-09-07T15:00:00.000Z', sourceReceipts })
    assert.equal(requestBody.writeMode, 'source-ingestion')
    assert.equal(requestBody.source, 'plaid')
    assert.equal(requestBody.expectedVersion, 0)
    assert.equal(requestBody.hash, hashValue(requestBody.value))
    assert.deepEqual(requestBody.sourceReceipts, sourceReceipts)
    assert.equal(result.durable, true)
    assert.deepEqual(JSON.parse(storage.getItem('plaid_actuals_cache')), transactions)
    assert.equal(JSON.parse(storage.getItem('brevity_shared_state_meta_v1')).plaid_actuals_cache.version, 1)
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})

test('transaction source imports fail before the network without a server-issued receipt', async () => {
  const originalFetch = globalThis.fetch
  const restore = installBrowserGlobals()
  let calls = 0
  globalThis.fetch = async () => { calls += 1; throw new Error('must not run') }
  try {
    await assert.rejects(
      persistSharedSourceImport(memoryStorage(), 'plaid_actuals_cache', []),
      error => error.code === 'SOURCE_RECEIPT_REQUIRED',
    )
    assert.equal(calls, 0)
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})

test('account source imports fail before the network without a server-issued receipt', async () => {
  const originalFetch=globalThis.fetch
  const restore=installBrowserGlobals()
  let calls=0
  globalThis.fetch=async()=>{calls+=1;throw new Error('must not run')}
  try{
    await assert.rejects(
      persistSharedSourceImport(memoryStorage(), 'lslj_finance_v9', {accounts:[],transactions:[]}),
      error=>error.code==='SOURCE_RECEIPT_REQUIRED',
    )
    assert.equal(calls,0)
  }finally{
    globalThis.fetch=originalFetch
    restore()
  }
})

test('a durable snapshot with pending cursor acknowledgement is cached but reported stale', async () => {
  const originalFetch = globalThis.fetch
  const restore = installBrowserGlobals()
  const prior = JSON.stringify([{ id:'verified' }])
  const storage = memoryStorage({
    plaid_actuals_cache:prior,
    brevity_shared_state_meta_v1:JSON.stringify({ plaid_actuals_cache:{ hash:hashValue(prior), version:4 } }),
  })
  const next = [{ id:'new' }]
  globalThis.fetch = async (_url, options = {}) => {
    const request = JSON.parse(options.body)
    return { ok:true, json:async () => ({
      record:{ ...request, version:5 },
      sourceAcknowledgementPending:true,
      error:'Snapshot saved; cursor acknowledgement pending.',
    }) }
  }
  try {
    await assert.rejects(
      persistSharedSourceImport(storage, 'plaid_actuals_cache', next, { sourceReceipts:[{ cursorIdentity:'item-1', batchId:'a'.repeat(64) }] }),
      error => error.code === 'SOURCE_RECEIPT_ACK_PENDING',
    )
    assert.equal(storage.getItem('plaid_actuals_cache'), JSON.stringify(next))
    assert.equal(JSON.parse(storage.getItem('brevity_shared_state_meta_v1')).plaid_actuals_cache.version, 5)
    assert.equal(getSharedStateHealth(storage).status, 'degraded')
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})

test('source data remains invisible until exact durable acknowledgement', async () => {
  const prior = JSON.stringify([{ id:'verified' }])
  const next = [{ id:'new' }]
  const storage = memoryStorage({
    plaid_actuals_cache:prior,
    brevity_shared_state_meta_v1:JSON.stringify({ plaid_actuals_cache:{ hash:hashValue(prior), version:4 } }),
  })
  const originalFetch = globalThis.fetch
  const restore = installBrowserGlobals()
  let release
  const gate = new Promise(resolve => { release = resolve })
  let started
  const didStart = new Promise(resolve => { started = resolve })
  globalThis.fetch = async (_url, options = {}) => {
    const request = JSON.parse(options.body)
    started()
    await gate
    return { ok:true, json:async () => ({ record:{ ...request, version:5 } }) }
  }
  try {
    const pending = persistSharedSourceImport(storage, 'plaid_actuals_cache', next, { sourceReceipts:[{ cursorIdentity:'item-1', batchId:'a'.repeat(64) }] })
    await didStart
    assert.equal(storage.getItem('plaid_actuals_cache'), prior)
    release()
    await pending
    assert.equal(storage.getItem('plaid_actuals_cache'), JSON.stringify(next))
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})

test('failed, inexact, and conflicting source acknowledgements keep verified local truth', async () => {
  const prior = JSON.stringify([{ id:'verified' }])
  const meta = JSON.stringify({ plaid_actuals_cache:{ hash:hashValue(prior), version:4 } })
  const originalFetch = globalThis.fetch
  const restore = installBrowserGlobals()
  try {
    const unavailable = memoryStorage({ plaid_actuals_cache:prior, brevity_shared_state_meta_v1:meta })
    globalThis.fetch = async () => ({ ok:false, status:503, json:async () => ({ error:'Cloud unavailable.' }) })
    const sourceOptions = { sourceReceipts:[{ cursorIdentity:'item-1', batchId:'a'.repeat(64) }] }
    await assert.rejects(persistSharedSourceImport(unavailable, 'plaid_actuals_cache', [{ id:'new' }], sourceOptions), /Cloud unavailable/)
    assert.equal(unavailable.getItem('plaid_actuals_cache'), prior)

    const inexact = memoryStorage({ plaid_actuals_cache:prior, brevity_shared_state_meta_v1:meta })
    globalThis.fetch = async (_url, options = {}) => {
      const request = JSON.parse(options.body)
      const wrong = '[{"id":"wrong"}]'
      return { ok:true, json:async () => ({ record:{ ...request, value:wrong, hash:hashValue(wrong), version:5 } }) }
    }
    await assert.rejects(persistSharedSourceImport(inexact, 'plaid_actuals_cache', [{ id:'new' }], sourceOptions), error => error.code === 'SOURCE_IMPORT_NOT_ACKNOWLEDGED')
    assert.equal(inexact.getItem('plaid_actuals_cache'), prior)

    const conflict = memoryStorage({ plaid_actuals_cache:prior, brevity_shared_state_meta_v1:meta })
    const server = '[{"id":"newer-server"}]'
    globalThis.fetch = async () => ({ ok:true, json:async () => ({ conflict:true, error:'Changed.', record:{ key:'plaid_actuals_cache', value:server, hash:hashValue(server), version:5 } }) })
    await assert.rejects(persistSharedSourceImport(conflict, 'plaid_actuals_cache', [{ id:'stale' }], sourceOptions), error => error.code === 'VERSION_CONFLICT' && error.status === 409)
    assert.equal(conflict.getItem('plaid_actuals_cache'), server)
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})

test('a local mutation racing a source request cannot be presented as a completed refresh', async () => {
  const prior = '{"accounts":[],"transactions":[]}'
  const next = { accounts:[], transactions:[] }
  const storage = memoryStorage({
    lslj_finance_v9:prior,
    brevity_shared_state_meta_v1:JSON.stringify({ lslj_finance_v9:{ hash:hashValue(prior), version:2 } }),
  })
  const originalFetch = globalThis.fetch
  const restore = installBrowserGlobals()
  let release
  const gate = new Promise(resolve => { release = resolve })
  let started
  const didStart = new Promise(resolve => { started = resolve })
  globalThis.fetch = async (_url, options = {}) => {
    const request = JSON.parse(options.body)
    started()
    await gate
    return { ok:true, json:async () => ({ record:{ ...request, version:3 } }) }
  }
  try {
    const pending = persistSharedSourceImport(storage, 'lslj_finance_v9', next, { accountSourceReceipt:{ payload:'verified', signature:'a'.repeat(64) } })
    await didStart
    storage.setItem('lslj_finance_v9', '{"unreviewed":true}')
    release()
    await assert.rejects(pending, error => error.code === 'SOURCE_IMPORT_SUPERSEDED' && error.status === 409)
    assert.equal(storage.getItem('lslj_finance_v9'), '{"unreviewed":true}')
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})

test('record construction retains the exact acknowledged CAS version', () => {
  const value = '[]'
  const storage = memoryStorage({
    brevity_shared_state_meta_v1:JSON.stringify({ plaid_actuals_cache:{ hash:hashValue(value), version:9 } }),
  })
  assert.deepEqual(buildSharedRecord(storage, 'plaid_actuals_cache', value, '2026-09-07T15:00:00.000Z'), {
    key:'plaid_actuals_cache', value, hash:hashValue(value), updatedAt:'2026-09-07T15:00:00.000Z', expectedVersion:9,
  })
})

test('quota failure preserves a browser-only record when its recovery backup cannot be written',()=>{
 const storage=memoryStorage({homehq_items_v1:'unsynced work'})
 storage.setItem=()=>{const error=new Error('The quota has been exceeded.');error.name='QuotaExceededError';throw error}
 assert.throws(()=>reconcileSharedRecords(storage,{}),error=>error.code==='HOUSEHOLD_STORAGE_FULL')
 assert.equal(storage.getItem('homehq_items_v1'),'unsynced work')
})
test('quota failure does not overwrite local work with remote state when backup fails',()=>{
 const storage=memoryStorage({homehq_items_v1:'unsynced work'})
 storage.setItem=()=>{const error=new Error('The quota has been exceeded.');error.name='QuotaExceededError';throw error}
 assert.throws(()=>reconcileSharedRecords(storage,{homehq_items_v1:{value:'remote',version:1}}),/browser’s storage is full/)
 assert.equal(storage.getItem('homehq_items_v1'),'unsynced work')
})
test('sync removes only backups identical to a fetched server record',()=>{
 const storage=memoryStorage({homehq_items_v1:'remote',homehq_items_v1_backup:'remote',homehq_items_v1_local_backup_before_cloud:'unique local edit'})
 reconcileSharedRecords(storage,{homehq_items_v1:{value:'remote',version:1}})
 assert.equal(storage.getItem('homehq_items_v1_backup'),null)
 assert.equal(storage.getItem('homehq_items_v1_local_backup_before_cloud'),'unique local edit')
})
test('acknowledged records do not create another snapshot on every sync',()=>{
 const storage=memoryStorage({homehq_items_v1:'old',brevity_shared_state_meta_v1:JSON.stringify({homehq_items_v1:{hash:hashValue('old'),version:1}})})
 reconcileSharedRecords(storage,{homehq_items_v1:{value:'new',version:2}})
 assert.equal(storage.getItem('homehq_items_v1'),'new')
 assert.equal(storage.getItem('homehq_items_v1_local_backup_before_cloud'),null)
})

test('routine synchronization preserves dated Plaid history and publishes metadata-only evidence updates',()=>{
 const key='lslj_finance_v9',value=JSON.stringify({accounts:[],transactions:[]})
 const storage=memoryStorage({[key]:value})
 const record={key,value,version:1,plaidAccountReceipt:{sourceUpdatedAt:123},plaidBalanceHistory:[{date:'2026-10-20',capturedAt:'2026-10-20T12:00:00Z',balances:{bank:1000}}]}
 const first=reconcileSharedRecords(storage,{[key]:record})
 assert.ok(first.applied.includes(key))
 assert.deepEqual(JSON.parse(storage.getItem('brevity_shared_state_meta_v1'))[key].plaidBalanceHistory,record.plaidBalanceHistory)
 assert.deepEqual(reconcileSharedRecords(storage,{[key]:record}).applied,[])
 const updated={...record,version:2,plaidBalanceHistory:[...record.plaidBalanceHistory,{date:'2026-10-21',balances:{bank:1000}}]}
 assert.ok(reconcileSharedRecords(storage,{[key]:updated}).applied.includes(key))
 assert.equal(JSON.parse(storage.getItem('brevity_shared_state_meta_v1'))[key].plaidBalanceHistory.length,2)
 assert.deepEqual(JSON.parse(storage.getItem('brevity_shared_state_meta_v1'))[key].plaidAccountReceipt,{sourceUpdatedAt:123})
})

test('overlapping household refreshes share one download and permit a fresh download after completion', async () => {
  const originalFetch = globalThis.fetch
  let resolve, calls = 0
  globalThis.fetch = async () => { calls++; return new Promise(done => { resolve = done }) }
  try {
    const firstStorage = memoryStorage(), secondStorage = memoryStorage()
    const first = syncSharedState(firstStorage), second = syncSharedState(secondStorage)
    assert.equal(calls, 1)
    resolve({ok:true,json:async()=>({records:{}})})
    await Promise.all([first,second])
    assert.equal(getSharedStateHealth(firstStorage).status,'healthy')
    assert.equal(getSharedStateHealth(secondStorage).status,'healthy')
    const next = syncSharedState(firstStorage)
    assert.equal(calls, 2)
    resolve({ok:true,json:async()=>({records:{}})})
    await next
  } finally { globalThis.fetch = originalFetch }
})

test('failed shared downloads preserve local records and release the next retry', async () => {
  const originalFetch = globalThis.fetch
  const storage = memoryStorage({[SHARED_STATE_KEYS[0]]:'preserve me'})
  let reject, calls = 0
  globalThis.fetch = async () => { calls++; return new Promise((_,fail)=>{reject=fail}) }
  try {
    const first=syncSharedState(storage), second=syncSharedState(storage)
    reject(Object.assign(new Error('aborted'),{name:'AbortError'}))
    const results=await Promise.allSettled([first,second])
    assert.equal(calls,1)
    assert.ok(results.every(row=>row.status==='rejected'&&/timed out/.test(row.reason.message)))
    assert.equal(storage.getItem(SHARED_STATE_KEYS[0]),'preserve me')
    const next=syncSharedState(storage)
    assert.equal(calls,2)
    reject(new Error('offline'))
    await assert.rejects(next,/offline/)
  } finally {globalThis.fetch=originalFetch}
})

test('interrupted bank saves recover only an exact newly committed server record without replaying the PUT', async () => {
  const originalFetch = globalThis.fetch
  const restore = installBrowserGlobals()
  try {
    for (const failure of ['timeout', 'network']) {
      const storage = memoryStorage()
      const calls = []
      let submitted
      globalThis.fetch = async (_url, options) => {
        calls.push(options.method)
        if (options.method === 'PUT') {
          submitted = JSON.parse(options.body)
          if (failure === 'network') throw new TypeError('Load failed')
          throw Object.assign(new Error('aborted'), { name:'AbortError' })
        }
        return {ok:true,json:async()=>({records:{plaid_actuals_cache:{...submitted,source:'plaid',version:1}}})}
      }
      const result = await persistSharedSourceImport(storage, 'plaid_actuals_cache', [{id:'verified'}], {
        sourceReceipts:[{cursorIdentity:'item-1',batchId:'a'.repeat(64)}],
      })
      assert.equal(result.durable, true)
      assert.deepEqual(calls, ['PUT','GET'])
      assert.deepEqual(JSON.parse(storage.getItem('plaid_actuals_cache')), [{id:'verified'}])
    }
  } finally { globalThis.fetch = originalFetch; restore() }
})

test('interrupted bank saves retain the cache when readback is absent, old, different, or unavailable', async () => {
  const originalFetch = globalThis.fetch
  const restore = installBrowserGlobals()
  try {
    for (const mismatch of ['absent','version','value','hash','source','unavailable']) {
      const storage = memoryStorage({plaid_actuals_cache:'[]'})
      let submitted
      globalThis.fetch = async (_url, options) => {
        if (options.method === 'PUT') {
          submitted = JSON.parse(options.body)
          throw Object.assign(new Error('aborted'), {name:'AbortError'})
        }
        if (mismatch === 'unavailable') throw new TypeError('offline')
        const record = {...submitted,source:'plaid',version:1}
        if (mismatch === 'version') record.version = 0
        if (mismatch === 'value') record.value = '[]'
        if (mismatch === 'hash') record.hash = 'wrong'
        if (mismatch === 'source') record.source = 'manual'
        return {ok:true,json:async()=>({records:mismatch === 'absent' ? {} : {plaid_actuals_cache:record}})}
      }
      await assert.rejects(persistSharedSourceImport(storage,'plaid_actuals_cache',[{id:'new'}],{
        sourceReceipts:[{cursorIdentity:'item-1',batchId:'a'.repeat(64)}],
      }), {code:'HOUSEHOLD_REQUEST_TIMEOUT'})
      assert.equal(storage.getItem('plaid_actuals_cache'),'[]')
    }
  } finally { globalThis.fetch = originalFetch; restore() }
})

test('large bank snapshots fit under quota without changing the acknowledged JSON', async () => {
  const { readCachedRecord } = await import('./bankCache.js')
  const key = 'plaid_actuals_cache'
  const value = JSON.stringify(Array.from({length:5000}, (_, id)=>({id, merchant:'Coffee ☕ 東京', amount:49.99})))
  const storage = memoryStorage({[key]:value})
  const save = storage.setItem
  storage.setItem = (name, raw) => {
    if (raw.length > 65536) throw Object.assign(new Error('quota exceeded'), {name:'QuotaExceededError'})
    save(name, raw)
  }
  const records = {[key]:{value, version:7, hash:hashValue(value)}}
  reconcileSharedRecords(storage, records)
  assert.ok(storage.getItem(key).length < 65536)
  assert.equal(readCachedRecord(storage, key), value)
  assert.equal(getAcknowledgedSharedStateVersion(storage, key), 7)
  assert.deepEqual(reconcileSharedRecords(storage, records).applied, [])
  save(key, '[]')
  assert.equal(readCachedRecord(storage, key), '[]')
})

test('quota recovery waits for commit, detects competing edits and preserves partial notifications', async () => {
  const originalFetch = globalThis.fetch, db = globalThis.indexedDB
  const key = 'homehq_items_v1'
  const records = {fp_goals:{value:'updated', version:1}, [key]:{value:'remote', version:2}}
  globalThis.fetch = async () => ({ok:true, json:async()=>({records})})
  try {
    for (const mode of ['commit','race','abort']) {
      const storage = memoryStorage({[key]:'draft'})
      const save = storage.setItem
      storage.setItem = (name, raw) => {
        if (name.endsWith('_local_backup_before_cloud')) throw Object.assign(new Error(), {name:'QuotaExceededError'})
        save(name, raw)
      }
      let copy
      globalThis.indexedDB = {open(){
        const tx = {objectStore:()=>({add:row=>{copy=row}})}
        const req = {result:{transaction:()=>tx, close(){}}}
        queueMicrotask(()=>{
          req.onsuccess()
          assert.equal(storage.getItem(key),'draft')
          if (mode==='race') save(key,'later')
          if (mode==='abort') tx.onabort()
          else tx.oncomplete()
        })
        return req
      }}
      if (mode==='commit') {
        const result = await syncSharedState(storage)
        assert.deepEqual(result.applied,['fp_goals',key])
        assert.equal(storage.getItem(key),'remote')
      } else {
        await assert.rejects(syncSharedState(storage), mode==='race'?/changed during/:/storage is full/)
        assert.equal(storage.getItem(key), mode==='race'?'later':'draft')
      }
      assert.equal(copy.value,'draft')
      assert.equal(copy.key,key+'_local_backup_before_cloud')
    }
  } finally { globalThis.fetch=originalFetch; globalThis.indexedDB=db }
})

test('unchanged downloads reuse the verified snapshot and still reconcile local edits', async t => {
  const storage = memoryStorage()
  const calls = []
  t.mock.method(globalThis,'fetch',async (_,options)=>{
    calls.push(options.headers['x-brevity-snapshot'])
    const info = {householdId:'family',snapshot:'token'}
    return {ok:true,json:async()=>calls.length===1
      ? {...info,records:{fp_goals:{value:'[]',version:1}}}
      : {...info,unchanged:true}}
  })
  await syncSharedState(storage)
  storage.setItem('fp_goals','draft')
  await syncSharedState(storage)
  assert.equal(calls[1],'token')
  assert.equal(storage.getItem('fp_goals'),'[]')
  assert.equal(storage.getItem('fp_goals_local_backup_before_cloud'),'draft')
})

test('truncated and missing downloads never reconcile as an empty household', async t => {
  let calls = 0
  const storage = memoryStorage({fp_goals:'draft'})
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>{
    if (++calls===1) throw new SyntaxError('truncated')
    return {}
  }}))
  await assert.rejects(syncSharedState(storage), /incomplete/)
  assert.equal(calls,2)
  assert.equal(storage.getItem('fp_goals'),'draft')
  assert.equal(getSharedStateHealth(storage).status,'degraded')
})

test('stalled response body retries once on a new signal without replaying a write', async t => {
  const storage = memoryStorage({fp_goals:'draft'})
  const signals=[]
  t.mock.timers.enable({apis:['setTimeout']})
  t.mock.method(globalThis,'fetch',async (_,options)=>{
    assert.equal(options.method,'GET')
    signals.push(options.signal)
    return {ok:true,json:async()=>{
      if (signals.length===1) {
        t.mock.timers.tick(45000)
        options.signal.throwIfAborted()
      }
      return {records:{fp_goals:{value:'draft',version:2}}}
    }}
  })
  await syncSharedState(storage)
  assert.deepEqual(signals.map(s=>s.aborted),[true,false])
  assert.equal(getSharedStateHealth(storage).status,'healthy')
})
