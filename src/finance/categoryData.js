import {resolveCategory,storedCategoryCatalog} from './categoryCatalog.js'
export const CUSTOM_CATEGORY_STORAGE_KEY = 'brevity_finance_categories_v1'

export const DEFAULT_TRANSACTION_CATEGORIES = [
  'Food & Drink', 'Groceries', 'Restaurants', 'Coffee',
  'Housing', 'Mortgage', 'Rent', 'HOA',
  'Utilities', 'Electric', 'Water', 'Gas', 'Internet', 'Phone',
  'Transport', 'Gas/Fuel', 'Parking', 'Rideshare',
  'Insurance', 'Health Insurance', 'Auto Insurance', 'Home Insurance',
  'Entertainment', 'Streaming', 'Movies', 'Sports', 'Subscriptions',
  'Healthcare', 'Doctor', 'Pharmacy', 'Dental',
  'Education', 'Tuition', 'Books',
  'Savings', 'Investment',
  'Shopping', 'Clothing', 'Electronics',
  'Travel', 'Hotels', 'Airlines',
  'Personal Care',
  'Transfer',
  'Income', 'Paycheck',
  'Fees',
  'Other',
]

const categoryOrder = new Intl.Collator("en", { sensitivity:"base", numeric:true })

export function mergeCategoryOptions(...groups) {
  const options = []
  const seen = new Set()

  const catalog=storedCategoryCatalog()
  groups.flat(Infinity).forEach(value => {
    const category = typeof value === 'string' ? resolveCategory(value.trim(),catalog) : ''
    if(catalog.some(row=>row.name===category&&row.enabled===false))return
    const key = category.toLocaleLowerCase()
    if (!category || seen.has(key)) return
    seen.add(key)
    options.push(category)
  })

  return options.sort(categoryOrder.compare)
}

export function transactionCategories(transaction = {}) {
  return mergeCategoryOptions(
    transaction.category,
    transaction.cat,
    (transaction.splits || []).map(split => split?.category || split?.cat),
  )
}

export function categoriesFromTransactions(transactions = []) {
  return mergeCategoryOptions(transactions.map(transactionCategories))
}

function readJson(storage, key, fallback) {
  try {
    return JSON.parse(storage?.getItem(key) || 'null') ?? fallback
  } catch {
    return fallback
  }
}

export function loadStoredCategoryOptions(storage) {
  const financeData = readJson(storage, 'lslj_finance_v9', {})
  const actualOverrides = readJson(storage, 'lslj_tx_overrides_v1', {})

  return mergeCategoryOptions(
    (financeData.categoryCatalog||[]).filter(row=>row.enabled!==false).map(row=>row.name),
    readJson(storage, CUSTOM_CATEGORY_STORAGE_KEY, []),
    Object.values(readJson(storage, 'lslj_budget_v1', {}).categoryLimits || {}).map(entry=>entry.category),
    categoriesFromTransactions(financeData.transactions || []),
    categoriesFromTransactions(Object.values(actualOverrides)),
  )
}

export function saveStoredCategoryOptions(storage, categories) {
  try {
    storage?.setItem(CUSTOM_CATEGORY_STORAGE_KEY, JSON.stringify(mergeCategoryOptions(categories)))
    return true
  } catch {
    return false
  }
}

export function accountingCategoryOptions({ catalog = [], scheduled = [], actuals = [], rules = [], overrides = {}, budget = {} }) {
  const names = new Set([...DEFAULT_TRANSACTION_CATEGORIES, 'Food', ...catalog.map(row => row.name)])
  for (const row of [...scheduled, ...actuals, ...Object.values(overrides), ...rules]) {
    names.add(row.category || row.cat)
    for (const split of row.splits || []) names.add(split.category || split.cat)
    names.add(row.actions?.updateCategory?.value)
  }
  for (const limit of Object.values(budget.categoryLimits || {})) names.add(limit.category)
  const inactive = new Set(catalog.filter(row => row.enabled === false).map(row => row.name))
  return mergeCategoryOptions([...names].map(name => resolveCategory(name, catalog)).filter(name => !inactive.has(name)))
}
