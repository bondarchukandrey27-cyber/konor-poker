import type { TerminalRow } from './syntheticPushFold'

export function terminalReview(row: TerminalRow, choice: 'fold' | 'call', en: boolean) {
  const required = row.call / row.finalPot
  const difference = row.callEv - row.foldEv
  const error = row.rounding
  if (![required, difference, error, row.equity].every(Number.isFinite) ||
      required <= 0 || required >= 1 || error < 0 || row.foldEv !== 0 ||
      Math.abs(row.equity * row.finalPot - row.call - row.callEv) > error + 1e-9) {
    throw Error('Inconsistent terminal decision')
  }
  const pct = (value: number) => (100 * value).toFixed(3) + '%'
  const price = en
    ? `Calling ${row.call} BB for a final pot of ${row.finalPot} BB requires ${pct(required)} equity. Against the ${row.villain} range you have ${pct(row.equity)}.`
    : `Для колу ${row.call} BB за підсумкового банку ${row.finalPot} BB потрібно ${pct(required)} еквіті. Проти діапазону ${row.villain} у тебе ${pct(row.equity)}.`
  if (Math.abs(difference) <= error) {
    return price + (en ? ' The EV gap is within rounding error.' : ' Різниця EV у межах округлення.')
  }
  const best = difference > 0 ? 'call' : 'fold'
  const action = best === 'call' ? (en ? 'Call' : 'Кол') : (en ? 'Fold' : 'Фолд')
  const gap = Math.abs(difference).toFixed(4)
  if (best === choice) {
    return price + (en ? ` Your choice leads by ${gap} BB.` : ` Твоя дія має перевагу ${gap} BB.`)
  }
  return price + (en ? ` ${action} has ${gap} BB higher EV.` : ` ${action} має вищий EV на ${gap} BB.`)
}
