import {round} from './scenarioTax.js'

const payPeriods = {monthly:12, semimonthly:24, biweekly:26, weekly:52}

// Existing plans used the effective date as their first scheduled payment.
export function scheduledPay(row, date) {
  const first = row.firstPayDate || row.start
  if (date < first || (row.end && date > row.end)) return null
  const day = Number(date.slice(8))
  if (date !== first) {
    if (row.frequency === 'weekly' || row.frequency === 'biweekly') {
      const elapsed = (Date.parse(date) - Date.parse(first)) / 86400000
      if (elapsed % (row.frequency === 'weekly' ? 7 : 14)) return null
    } else if (row.frequency === 'semimonthly') {
      if (day !== 1 && day !== 16) return null
    } else {
      const last = new Date(Date.UTC(Number(date.slice(0,4)), Number(date.slice(5,7)), 0)).getUTCDate()
      if (day !== Math.min(Number(first.slice(8)), last)) return null
    }
  }
  const periods = payPeriods[row.frequency]
  const net = date === first && row.firstPayNet != null ? row.firstPayNet : round(row.monthlyNet * 12 / periods)
  return {net, gross:row.annualGross / periods}
}
