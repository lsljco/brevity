import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = file => readFileSync(new URL(file, import.meta.url), 'utf8')
test('forecast descriptions truncate visually, retaining full details and amount', () => {
  const css = source('./CashDayGroup.css')
  const label = css.match(/\.finance-calendar-description\s*\{([^}]+)\}/)[1]
  assert.match(label,/white-space:\s*nowrap/)
  assert.match(label,/text-overflow:\s*ellipsis/)
  assert.match(css,/\.finance-calendar-amount\s*\{[^}]*white-space:\s*nowrap/)
  const entry = source('./ForecastEntry.jsx')
  assert.match(entry,/transactionDescription\(tx\)/)
  assert.match(entry,/role="tooltip"/)
  assert.match(entry,/onFocus=/)
  for (const file of ['./FinancePlanner.jsx','./CashForecastAgenda.jsx']) {
    assert.equal(source(file).match(/<ForecastEntry /g).length,2)
  }
})
