import {isTransferTransaction} from './reportingData.js'
import {resolveCategory,storedCategoryCatalog,labelTransactionCategory} from './categoryCatalog.js'
import {matchesRuleCriteria,ruleAccountMatches} from './ruleCriteria.js'
function normalized(value) {
  return String(value ?? '').trim().toLowerCase()
}

function active(condition) {
  return Boolean(condition?.on)
}

export function transactionMatchesRule(transaction, rule, accounts = [], catalog = storedCategoryCatalog()) {
  if (!rule?.conditions && !rule?.criteria) return false
  if (transaction?.pending) return false
  if (!rule.applyToExisting && rule.createdDate && String(transaction.date || '') < rule.createdDate) return false

  const conditions = rule.conditions || {}
  if (rule.criteria) return matchesRuleCriteria(transaction,rule.criteria,accounts,catalog) && (!active(conditions.accounts) || ruleAccountMatches(transaction,conditions.accounts.value,accounts))
  if (active(conditions.originalStatement)) {
    const source = normalized(transaction.originalStatement || transaction.original_description || transaction.name)
    const value = normalized(conditions.originalStatement.value)
    const mode = conditions.originalStatement.match || 'contains'
    if (mode === 'contains' && !source.includes(value)) return false
    if (mode === 'starts' && !source.startsWith(value)) return false
    if (mode === 'exactly' && source !== value) return false
  }
  if (active(conditions.merchantName)) {
    const source = normalized(transaction.merchant_name || transaction.name)
    const value = normalized(conditions.merchantName.value)
    const mode = conditions.merchantName.match || 'exactly'
    if (mode === 'contains' && !source.includes(value)) return false
    if (mode === 'starts' && !source.startsWith(value)) return false
    if (mode === 'exactly' && source !== value) return false
  }
  if (active(conditions.amount)) {
    const amount = Math.abs(Number(transaction.amount) || 0)
    if (conditions.amount.min !== '' && amount < Number(conditions.amount.min)) return false
    if (conditions.amount.max !== '' && amount > Number(conditions.amount.max)) return false
  }
  if (active(conditions.categories) && normalized(resolveCategory(transaction.category || transaction.cat,catalog)) !== normalized(resolveCategory(conditions.categories.value,catalog))) return false
  if (active(conditions.accounts)) {
    const selected = String(conditions.accounts.value || '')
    const local = accounts.find(account => String(account.id) === selected)
    const accepted = new Set([selected, String(local?.plaidAccountId || '')].filter(Boolean))
    if (!accepted.has(String(transaction.accountId || transaction.acct || ''))) return false
  }
  return true
}

export function applyTransactionRule(transaction, rule, accounts = [], catalog = storedCategoryCatalog()) {
  if (!transactionMatchesRule(transaction, rule, accounts,catalog)) return transaction
  const actions = rule.actions || {}
  const next = { ...transaction }
  if(active(actions.assignVendor) && actions.assignVendor.value) next._ruleVendorId = actions.assignVendor.value
  if (active(actions.renameMerchant) && actions.renameMerchant.value) next.name = actions.renameMerchant.value.trim()
  if (active(actions.updateCategory) && actions.updateCategory.value) { next.category = resolveCategory(actions.updateCategory.value.trim(),catalog); next._categoryResolved = true; if (transaction._ruleAppliedCategory && normalized(transaction._ruleAppliedCategory)!==normalized(next.category)) next._ruleCategoryConflict=true; next._ruleAppliedCategory = next.category }
  if (active(actions.addTags) && actions.addTags.value) {
    const tags = Array.isArray(next.tags) ? next.tags : String(next.tags || '').split(',')
    next.tags = [...new Set([...tags, ...String(actions.addTags.value).split(',')].map(tag => tag.trim()).filter(Boolean))]
  }
  if (active(actions.hideTransaction)) next._deleted = true
  if (active(actions.reviewStatus)) next.needsReview = actions.reviewStatus.value || 'Anyone'
  if (active(actions.linkGoal) && actions.linkGoal.value) next.goal = actions.linkGoal.value.trim()
  if (Array.isArray(rule.splits) && rule.splits.length) {
    next.splits = rule.splits.map(split => ({ ...split, cat: String(split.cat || '').trim(), amount: Number(split.amount) || 0 }))
  }
  return labelTransactionCategory(next,catalog)
}

export function applyTransactionRules(transaction, rules = [], accounts = [], catalog = storedCategoryCatalog()) {
  let source = transaction
  if (Object.hasOwn(transaction, '_ruleAppliedCategory')) {
    source = {...transaction}
    delete source._ruleAppliedCategory
    delete source._ruleCategoryConflict
  }
  return labelTransactionCategory(rules.reduce((current, rule) => applyTransactionRule(current, rule, accounts,catalog), source),catalog)
}

export function hasMatchingCategoryRule(row) {
  const category = normalized(row.category || row.cat)
  return Boolean(category && category !== 'uncategorized' && category === normalized(row._ruleAppliedCategory))
}

// Recompute on every rule pass. Never persist a synthetic manual override.
export function acceptedByRule(row) {
  return hasMatchingCategoryRule(row) && !row.pending && !row._deleted &&
    !row._ruleCategoryConflict && !row._acceptedCategory && row._categorySource !== 'reviewed' &&
    row.type !== 'transfer' && !isTransferTransaction(row)
}
