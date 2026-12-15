// Run against an isolated local Next server with playwright-core available on NODE_PATH.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const host = 'http://127.0.0.1:3674'

function fixture(multiway) {
  const positions = ['UTG', 'UTG1', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']
  const cards = ['4c5c', '6c7c', '8c9c', 'TcJc', 'QsJs', 'KhQh', '2s3s', 'AsAd']
  const board = ['2d', '7h', '9s', 'Td', '3d']
  const aggressor = multiway ? 'CO' : 'BTN'
  const seats = positions.map((position, index) => {
    const active = ['BTN', 'BB'].includes(position) || (multiway && position === 'CO')
    const startingStack = multiway && position === 'CO' ? 2 : 20
    const streetCommitted = position === 'BB' ? 1 : position === 'SB' ? 0.5 : active ? 2 : 0
    const committed = streetCommitted + (position === 'BB' ? 1 : 0)
    return { position, cards: cards[index].match(/../g).map(([rank, suit]) => ({ rank, suit })),
      hand: position === 'BB' ? 'AA' : position === 'BTN' ? 'KQs' : 'QJs',
      startingStack, streetCommitted, committed, remainingStack: startingStack - committed,
      allIn: active && committed === startingStack, folded: !active, enteredPot: active }
  })
  function record(position, action, scenario, villain) {
    return { position, action, amount: position === 'BB' ? 1 : 2, label: action,
      stack_before: position === 'BB' ? 18 : seats.find(s => s.position === position).startingStack,
      stack_after: position === 'BB' ? 17 : seats.find(s => s.position === position).remainingStack,
      scenario, villain, effective_stack: multiway ? 5 : 20,
      weights: { raise: 0, call: 1, fold: 0 }, grade: null }
  }
  const history = [record(aggressor, 'raise', 'open')]
  if (multiway) history.push(record('BTN', 'call', 'vs-raise', 'CO'))
  const pot = seats.reduce((sum, seat) => sum + seat.committed, 0)
  const before = { hero: 'BB', toAct: 7, seats, raises: 1, opener: aggressor, aggressor,
    acted: multiway ? ['CO', 'BTN'] : ['BTN'], pot, ended: false, validFlop: false, actionHistory: history }
  const completed = { ...before, toAct: null, ended: true, validFlop: !multiway, endReason: 'preflop-complete', pot: pot + 1,
    seats: seats.map(seat => seat.position === 'BB' ? { ...seat, committed: 3, streetCommitted: 2, remainingStack: 17 } : seat),
    actionHistory: [...history, record('BB', 'call', 'vs-raise', aggressor)] }
  return { version: 1, id: 'model-fixture', format: 'mtt', rangeType: 'gto', stack: 20, players: 8,
    hero: 'BB', villain: 'BTN', heroCards: ['As', 'Ad'], villainCards: ['Kh', 'Qh'], board,
    preflop: { decisions: [{ state: before, expectedAction: 'call' }], completed },
    postflop: { allInPreflop: false, solver: null, events: multiway ? [] : [
      { type: 'decision', street: 'flop', board: board.slice(0, 3), pot: completed.pot,
        player: 0, stacks: [17, 18], combo: 'AsAd', selected: 0, expected: 0,
        actions: [{ kind: 'check', amount_to: null }], frequencies: [1] },
    ] } }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    for (const [width, multiway] of [[375, false], [390, true], [430, true]]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: true, serviceWorkers: 'block' })
      page.setDefaultTimeout(25000)
      const records = []
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await page.route('**/*', route => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.origin !== host) return route.abort()
        if (url.pathname.endsWith('/model-fixture.json')) return route.fulfill({ json: fixture(multiway) })
        if (url.pathname.startsWith('/api/')) {
          if (url.pathname === '/api/history' && request.method() === 'POST') records.push(request.postDataJSON().hand)
          return route.fulfill({ json: { hands: [], handId: 1 } })
        }
        return route.continue()
      })
      await page.addInitScript(() => {
        localStorage.setItem('konor-language', 'en')
        localStorage.setItem('sharky-bot-speed-v1', 'skip')
        localStorage.setItem('sharky-onboarding-v1', '1')
        Math.random = () => 0.5
        window.Telegram = { WebApp: { initData: 'test-browser-fixture', ready() {}, expand() {},
          setHeaderColor() {}, setBackgroundColor() {} } }
      })
      await page.goto(host + '/play?replayHand=model-fixture')
      const post = page.getByRole('region', { name: 'Postflop', exact: true })
      try { await page.getByRole('button', { name: 'Call', exact: true }).click() }
      catch (error) {
        console.error((await page.locator('body').innerText()).slice(-2000), errors)
        throw error
      }
      await page.getByRole('button', { name: 'Continue', exact: true }).click()
      const sizes = [3, 4, 5]
      for (let index = 0; index < sizes.length; index++) {
        const check = post.getByRole('button', { name: 'Check', exact: true })
        await check.waitFor()
        const board = page.getByRole('img', { name: /^Board:/ })
        const label = await board.getAttribute('aria-label')
        assert.equal(label.split(': ')[1].trim().split(/\s+/).length, sizes[index])
        const actions = post.locator('.decision-button')
        const count = await actions.count()
        assert.ok(count >= 2, 'missing legal alternatives')
        if (multiway && index === 2) await post.getByRole('button', { name: /^Bet to/ }).first().click()
        else await check.click()
        await post.getByText('Decision EV', { exact: true }).waitFor()
        const panel = await post.innerText()
        assert.match(panel, /1024 simulations/)
        assert.match(panel, /standard error/)
        assert.doesNotMatch(panel, /NaN|Infinity|Skip situation/)
        assert.equal(await post.locator('[class*="evRow_"]').count(), count)
        await post.getByRole('button', { name: /continue/i }).click()
      }
      if (multiway) {
        const call = post.getByRole('button', { name: /^Call / })
        if (await call.isVisible()) {
          await call.click()
          await post.getByRole('button', { name: /continue/i }).click()
        }
      }
      await post.getByRole('button', { name: 'Next hand', exact: true }).waitFor()
      if (multiway) await post.getByText(/^Side pot /).first().waitFor()
      assert.equal(records.length, 1)
      const estimates = records[0].actions.filter(action => action.ev_source === 'postflop-continuation-model')
      assert.deepEqual(estimates.slice(0, 3).map(action => action.street), ['flop', 'turn', 'river'])
      assert.ok(estimates.every(action => action.rating_version === 'model-ev-v1' &&
        action.action_evs.every(Number.isFinite) && action.ev_standard_errors_bb.every(Number.isFinite)))
      await post.getByRole('button', { name: 'Next hand', exact: true }).click()
      await post.waitFor({ state: 'hidden' })
      assert.equal(records.length, 1, 'the settled hand should be saved only once')
      assert.deepEqual(errors, [])
      console.log(JSON.stringify({ width, multiway, stages: estimates.map(action => action.street), stored: records.length }))
      await page.close()
    }
  } finally { await browser.close() }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
