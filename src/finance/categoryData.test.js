import test from 'node:test'
import assert from 'node:assert/strict'
import { accountingCategoryOptions, categoriesFromTransactions, CUSTOM_CATEGORY_STORAGE_KEY, loadStoredCategoryOptions, mergeCategoryOptions, saveStoredCategoryOptions, transactionCategories } from './categoryData.js'

function memoryStorage(values = {}) {
  const records = new Map(Object.entries(values))
  return {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
  }
}

test('keeps freehand categories and removes blank or case-insensitive duplicates', () => {
  assert.deepEqual(
    mergeCategoryOptions(['Housing', '  Tithes  '], ['tithes', '', null, 'Pet Care']),
    ['Housing', 'Pet Care', 'Tithes'],
  )
})

test('finds custom categories on transactions and their splits', () => {
  const transaction = {
    category: 'Business Supplies',
    splits: [{ cat: 'Client Meals' }, { category: 'Mileage' }],
  }

  assert.deepEqual(transactionCategories(transaction), ['Business Supplies', 'Client Meals', 'Mileage'])
  assert.deepEqual(categoriesFromTransactions([transaction, { cat: 'Tithes' }]), [
    'Business Supplies', 'Client Meals', 'Mileage', 'Tithes',
  ])
})

test('persists custom categories and restores categories already used by transactions', () => {
  const storage = memoryStorage({
    lslj_finance_v9: JSON.stringify({ transactions: [{ cat: 'Construction Materials' }] }),
    lslj_tx_overrides_v1: JSON.stringify({ bank1: { category: 'Tithes' } }),
  })

  assert.equal(saveStoredCategoryOptions(storage, ['Pet Care', ' pet care ']), true)
  assert.equal(storage.getItem(CUSTOM_CATEGORY_STORAGE_KEY), JSON.stringify(['Pet Care']))
  assert.deepEqual(loadStoredCategoryOptions(storage), ['Construction Materials', 'Pet Care', 'Tithes'])
})

test('lists mixed-case accounting and custom categories alphabetically', () => {
  assert.deepEqual(mergeCategoryOptions(['Pharmacy','ENTERTAINMENT','auto insurance'], ['Dental','Health Insurance']),
    ['auto insurance','Dental','ENTERTAINMENT','Health Insurance','Pharmacy'])
})

test('scheduled editors include active member income from the full chart and resolve old names', () => {
  const choices = accountingCategoryOptions({
    catalog: [{name:'Member A Income', aliases:['Previous Income']}, {name:'Inactive Income',enabled:false}],
    scheduled:[{cat:'Previous Income'}],
    actuals:[{category:'Member B Income', splits:[{category:'Member C Income'}]}],
    rules:[{actions:{updateCategory:{value:'Member D Income'}}}],
    overrides:{id:{category:'Member E Income'}},
    budget:{categoryLimits:{id:{category:'Member F Income'}}},
  })
  assert.deepEqual(choices.filter(name => name.endsWith(' Income')), ['Member A Income','Member B Income','Member C Income','Member D Income','Member E Income','Member F Income'])
  assert.ok(choices.includes('Income'))
})
