export function summarizeActuals(transactions = [], year = new Date().getFullYear()) {
  const months = Array.from({ length: 12 }, (_, month) => ({ month, income: 0, expenses: 0, net: 0 }))
  const expensesByCategory = {}
  const vendorSpend = {}
  transactions.forEach(transaction => {
    if (transaction?.pending || isTransferTransaction(transaction)) return
    const date = new Date(`${transaction.date}T12:00:00`)
    if (Number.isNaN(date.getTime()) || date.getFullYear() !== year) return
    const amount = Number(transaction.amount) || 0
    const bucket = months[date.getMonth()]
    if (amount < 0) {
      if (!isRealizedIncomeTransaction(transaction)) return
      bucket.income += Math.abs(amount)
    } else {
      bucket.expenses += amount
      const category = transaction.category || transaction.cat || 'Uncategorized'
      expensesByCategory[category] = (expensesByCategory[category] || 0) + amount
      const vendor = transaction.vendorName || transaction.merchant_name || transaction.name || 'Unknown vendor'
      vendorSpend[vendor] = (vendorSpend[vendor] || 0) + amount
    }
    bucket.net = bucket.income - bucket.expenses
  })
  const income = months.reduce((sum, month) => sum + month.income, 0)
  const expenses = months.reduce((sum, month) => sum + month.expenses, 0)
  return {
    months,
    income,
    expenses,
    net: income - expenses,
    margin: income ? ((income - expenses) / income) * 100 : 0,
    expensesByCategory: Object.entries(expensesByCategory).sort((a,b) => b[1] - a[1]),
    vendorSpend: Object.entries(vendorSpend).sort((a,b) => b[1] - a[1]),
  }
}

export function buildBalanceSheet(accounts = []) {
  const assetTypes = new Set(['checking', 'savings', 'investment', 'cash'])
  const liabilityTypes = new Set(['credit', 'loan', 'debt'])
  const assets = accounts.filter(account => assetTypes.has(account.type)).map(account => ({ ...account, reportBalance: Number(account.balance) || 0 }))
  const liabilities = accounts.filter(account => liabilityTypes.has(account.type)).map(account => ({ ...account, reportBalance: Math.abs(Number(account.balance) || 0) }))
  const totalAssets = assets.reduce((sum, account) => sum + account.reportBalance, 0)
  const totalLiabilities = liabilities.reduce((sum, account) => sum + account.reportBalance, 0)
  return { assets, liabilities, totalAssets, totalLiabilities, equity: totalAssets - totalLiabilities }
}

export function transactionDirection(transaction) {
  if (isTransferTransaction(transaction)) return 'transfer'
  return Number(transaction?.amount) < 0 ? 'income' : 'expense'
}

export function isRecognizedIncomeTransaction(transaction, { allowPending = true } = {}) {
  if ((!allowPending && transaction?.pending) || isTransferTransaction(transaction) || Number(transaction?.amount) >= 0) return false
  const category = String(transaction?.category==='Uncategorized'&&transaction?._reviewSourceCategory ? transaction._reviewSourceCategory : transaction?.category || transaction?.cat || '').toLowerCase().replaceAll('_', ' ')
  const name = String(transaction?.name || transaction?.merchant_name || transaction?.originalStatement || transaction?.original_description || '').toLowerCase()
  if (/\b(?:memo credit pos|merchant credit|purchase refund|refund|reversal|cash ?back)\b/.test(name)) return false
  return /\b(?:income|payroll|salary|wages?|interest|dividend|pension|benefits?|reimbursement)\b/.test(`${category} ${name}`)
}

export function isRealizedIncomeTransaction(transaction) {
  return isRecognizedIncomeTransaction(transaction, { allowPending:false })
}

export function actualTransactionKind(transaction) {
  if (isTransferTransaction(transaction)) return 'transfer'
  if (Number(transaction?.amount) >= 0) return 'expense'
  return isRealizedIncomeTransaction(transaction) ? 'income' : 'other-inflow'
}

export function isTransferTransaction(transaction) {
  if(transaction?._budgetFunding&&transaction.groceryFunding&&transaction.amount>0)return false
  // Reviewed household distributions leave the managed household cash boundary.
  // Preserve the bank category and signed amount; only management reporting changes.
  if(transaction?.managementCategory==='Dividend Expense' && Number(transaction.amount)>0)return false
  const category = String(transaction?.category==='Uncategorized'&&transaction?._reviewSourceCategory ? transaction._reviewSourceCategory : transaction?.category || transaction?.cat || '').toLowerCase().replaceAll('_', ' ')
  const name = String(transaction?.name || transaction?.merchant_name || '').toLowerCase()
  const statement = String(transaction?.originalStatement || transaction?.original_description || '').toLowerCase()
  // A numbered check identifies a debit, not a verified internal transfer.
  // Retain it as an unresolved outflow until its purpose is reviewed.
  if(Number(transaction?.amount)>0 && /^check\s*#\s*\d+$/i.test(name.trim()) &&
     !/\bolb transfer\b/.test(statement) && transaction.type!=='transfer' &&
     !transaction._acceptedCategory&&!transaction._ruleAppliedCategory&&transaction._categorySource!=='reviewed'&&
     !/^transfers?$/i.test(transaction.category||''))return false
  // A purchase routed through a processor is not a bank-to-bank transfer.
  if (Number(transaction.amount)>0 && /\bpaypal purchase\b/.test(name+' '+statement) &&
      !/\b(olb transfer|person to person|p2p|money sent)\b/.test(name+' '+statement) &&
      !transaction._acceptedCategory && !transaction._ruleAppliedCategory && transaction.type!=='transfer') return false
  const combined = `${category} ${name} ${statement}`

  // Plaid labels account-to-account movements as TRANSFER_IN / TRANSFER_OUT.
  // Credit-card payments are also balance movements, not household spending.
  return /\btransfer(?:s| in| out)?\b|\bcredit card payment\b|\bcard payment\b|\bpayment to (?:visa|mastercard|amex|american express|discover|capital one|chase)\b/.test(combined)
}

export function summarizeActualCashActivity(transactions = []) {
  return transactions.reduce((totals, transaction) => {
    if (isTransferTransaction(transaction)) return totals
    const signedAmount = Number(transaction?.amount) || 0
    const amount = Math.abs(signedAmount)
    if (signedAmount < 0) {
      totals.inflows += amount
      if (transaction?.pending) totals.pendingInflows += amount
      else if (isRealizedIncomeTransaction(transaction)) totals.income += amount
      else totals.otherInflows += amount
    } else {
      totals.expenses += amount
      if (transaction?.pending) totals.pendingExpenses += amount
    }
    totals.net = totals.inflows - totals.expenses
    return totals
  }, { income:0, otherInflows:0, pendingInflows:0, inflows:0, expenses:0, pendingExpenses:0, net:0 })
}

export function categoryGroup(category = '') {
  const value = String(category).toLowerCase()
  if (/income|paycheck|deposit|interest/.test(value)) return 'Income'
  if (/food|drink|grocer|restaurant|coffee/.test(value)) return 'Food & Dining'
  if (/fuel|gasoline|gas station/.test(value)) return 'Auto & Transport'
  if (/home|mortgage|rent|utility|electric|water|gas/.test(value)) return 'Housing'
  if (/shop|merchandise|clothing|electronic/.test(value)) return 'Shopping'
  if (/health|medical|doctor|dental|pharmacy/.test(value)) return 'Health & Wellness'
  if (/auto|transport|fuel|parking|rideshare/.test(value)) return 'Auto & Transport'
  if (/insurance/.test(value)) return 'Insurance'
  if (/subscription|streaming/.test(value)) return 'Subscriptions'
  if (/education|tuition|book/.test(value)) return 'Education'
  if (/saving|invest/.test(value)) return 'Savings & Investments'
  if (/transfer|payment/.test(value)) return 'Transfers'
  return 'Other'
}

export function reportKey(transaction, displayBy = 'category') {
  if(displayBy==='vendor')return transaction.vendorName||'Unassigned'
  if (displayBy === 'merchant') return transaction.merchant_name || transaction.name || 'Unknown merchant'
  const category = String(transaction.category || transaction.cat || 'Uncategorized')
  return displayBy === 'group' ? categoryGroup(category) : category
}

export function groupReportTransactions(transactions = [], direction = 'expense', displayBy = 'category') {
  const rows = new Map()
  transactions.filter(transaction => direction === 'income' ? isRealizedIncomeTransaction(transaction) : !transaction?.pending && transactionDirection(transaction) === direction).forEach(transaction => {
    const key = reportKey(transaction, displayBy)
    const current = rows.get(key) || { name: key, amount: 0, transactions: [] }
    current.amount += Math.abs(Number(transaction.amount) || 0)
    current.transactions.push(transaction)
    rows.set(key, current)
  })
  return [...rows.values()].sort((a, b) => b.amount - a.amount)
}

export function groupCashInflows(transactions = [], displayBy = 'category') {
  const rows = new Map()
  transactions.filter(transaction => !transaction?.pending && !isTransferTransaction(transaction) && Number(transaction?.amount) < 0).forEach(transaction => {
    const key = reportKey(transaction, displayBy)
    const current = rows.get(key) || { name:key, amount:0, transactions:[] }
    current.amount += Math.abs(Number(transaction.amount) || 0)
    current.transactions.push(transaction)
    rows.set(key, current)
  })
  return [...rows.values()].sort((a, b) => b.amount - a.amount)
}

export function reportStats(transactions = [], direction = 'expense') {
  const rows = transactions.filter(transaction => direction === 'income' ? isRealizedIncomeTransaction(transaction) : !transaction?.pending && transactionDirection(transaction) === direction)
  const total = rows.reduce((sum, transaction) => sum + Math.abs(Number(transaction.amount) || 0), 0)
  const largest = rows.reduce((max, transaction) => Math.max(max, Math.abs(Number(transaction.amount) || 0)), 0)
  return { total, count: rows.length, largest, average: rows.length ? total / rows.length : 0 }
}

export function matchesTransactionFilter(transaction, filter = {}) {
  if (!filter || Object.keys(filter).length === 0) return true
  if (filter.query) {
    const query = String(filter.query).trim().toLowerCase()
    const searchable = [transaction.name, transaction.merchant_name, transaction.originalStatement, transaction.original_description, transaction.category, transaction.cat, transaction.institution]
      .filter(Boolean).join(' ').toLowerCase()
    if (query && !searchable.includes(query)) return false
  }
  if (filter.ids?.length && !filter.ids.includes(transaction.id)) return false
  if (filter.dateFrom && String(transaction.date || '') < filter.dateFrom) return false
  if (filter.dateTo && String(transaction.date || '') > filter.dateTo) return false
  if (filter.excludeTransfers && isTransferTransaction(transaction)) return false
  if (filter.postedOnly && transaction.pending) return false
  if (filter.profitAndLossOnly && !(
    isRealizedIncomeTransaction(transaction)
    || (!transaction?.pending && transactionDirection(transaction) === 'expense')
  )) return false
  if (filter.realizedIncomeOnly && !isRealizedIncomeTransaction(transaction)) return false
  if (filter.direction && transactionDirection(transaction) !== filter.direction) return false
  if (filter.displayBy && filter.value && reportKey(transaction, filter.displayBy) !== filter.value) return false
  if (filter.budgetCategory && budgetCategoryForTransaction(transaction) !== filter.budgetCategory) return false
  return true
}

export function budgetCategoryForTransaction(transaction, { includeAllCredits = false } = {}) {
  if (transaction?.pending || isTransferTransaction(transaction)) return null
  if(transaction?.managementCategory==='Dividend Expense' && Number(transaction.amount)>0)return 'Dividend Expense'
  // Cash budgeting includes every posted non-transfer credit, including refunds
  // and deposits awaiting classification. Income reports keep stricter semantics.
  if (transactionDirection(transaction) === 'income') return includeAllCredits || isRealizedIncomeTransaction(transaction) ? 'Income' : null
  if(transaction._categoryResolved && transaction.category)return transaction.category
  const raw = String(transaction.category || transaction.cat || '').toLowerCase().replaceAll('_', ' ')
  const canonical = ['Housing','Utilities','Transportation','Insurance','Health','Debt','Food','Household','Family','Subscriptions','Discretionary','Other'].find(category => category.toLowerCase() === raw.trim())
  if (canonical) return canonical
  if (/home improvement|household/.test(raw)) return 'Household'
  if (/utilit|electric|water|internet|phone|cable/.test(raw)) return 'Utilities'
  if (/mortgage|rent|home|housing/.test(raw)) return 'Housing'
  if (/auto|transport|fuel|gas station|parking|rideshare/.test(raw)) return 'Transportation'
  if (/insurance/.test(raw)) return 'Insurance'
  if (/health|medical|doctor|dental|pharmacy/.test(raw)) return 'Health'
  if (/loan|debt|interest|bank fee/.test(raw)) return 'Debt'
  if (/food|drink|grocer|restaurant|coffee/.test(raw)) return 'Food'
  if (/subscription|streaming/.test(raw)) return 'Subscriptions'
  if (/child|family|education|tuition|school/.test(raw)) return 'Family'
  if (/home improvement|household/.test(raw)) return 'Household'
  if (/shop|merchandise|entertainment|personal care|travel/.test(raw)) return 'Discretionary'
  return 'Other'
}

export function summarizeBudgetActuals(transactions = [], options = {}) {
  return transactions.reduce((summary, transaction) => {
    const category = budgetCategoryForTransaction(transaction, options)
    if (!category) return summary
    const amount = Math.abs(Number(transaction.amount) || 0)
    summary[category] = (summary[category] || 0) + amount
    return summary
  }, {})
}
