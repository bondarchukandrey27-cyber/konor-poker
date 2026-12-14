// Run after next build. Optional playwright-core can live outside the repo.
const {chromium} = require('playwright-core')
const {spawn} = require('node:child_process')
const assert = require('node:assert/strict')
const {setTimeout: sleep} = require('node:timers/promises')
const host = 'http://[::1]:18312'
const server = spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','-H','::1','-p','18312'],
  {windowsHide:true,stdio:'inherit'})

async function run() {
  for (let i=0;i<40;i++) {
    if (server.exitCode !== null) throw Error('Next server stopped')
    if (await fetch(host+'/play').then(r=>r.ok).catch(()=>false)) break
    await sleep(500)
  }
  const browser = await chromium.launch({channel:process.env.SHARKY_BROWSER || 'msedge',headless:true})
  try {
    for (const [language,width] of [['ua',375],['en',390],['ua',430]]) {
      const page = await browser.newPage({viewport:{width,height:844},isMobile:true,serviceWorkers:'block'})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.setDefaultTimeout(20000)
      await page.route('**/*',r=>r.request().url().startsWith(host+'/') ? r.continue() : r.abort())
      await page.addInitScript(lang=>localStorage.setItem('konor-language',lang),language)
      await page.goto(host+'/play')
      await page.getByRole('button',{name:/Model EV/}).first().click()
      const en = language==='en'
      const table = page.locator('section.panel').filter({hasText:en?/Virtual table/:/Віртуальний стіл/}).first()
      const press = async button => {
        await button.click()
        await table.getByText(en?'Calculating…':'Розрахунок…').waitFor({state:'hidden'})
        assert.equal(await table.getByRole('alert').count(),0)
      }
      let decisions=0, alternatives=0
      const paid = en?'Payouts':'Виплати'
      for (const source of ['Rust','GTOpen','2-max','3-max','Rust','GTOpen','2-max','3-max']) {
        await press(table.getByRole('button',{name:new RegExp(source)}))
        for (let i=0;i<50;i++) {
          const before = await table.innerText()
          if (before.includes(paid)) break
          const actions = table.getByRole('button')
          const labels = await actions.allTextContents()
          const solver = !source.endsWith('max')
          const choice = solver ? decisions%2 : labels.findIndex(t=>/^(Кол|Чек|call|check)/.test(t))
          assert.ok(choice>=0)
          await press(actions.nth(choice))
          const review = await table.getByRole('status').innerText()
          assert.ok(review.includes('KONOR'))
          assert.doesNotMatch(review,/NaN|undefined|Infinity/)
          const rows = review.split('\n').slice(2, 2 + labels.length)
          labels.forEach((label,j) => {
            assert.ok(rows[j]?.startsWith((j===choice?'✓ ':'') + label + ' · '), review)
            assert.match(rows[j] ?? '', / · (?:Точний EV |Exact EV )?-?\d+(?:\.\d+)?(?: ± \d+(?:\.\d+)?)? BB/)
          })
          const pot = before.match(/(?:Банк|Pot) ([0-9.]+) BB/)[1]
          assert.ok(review.includes((en?'Pot before action ':'Банк до дії ')+(solver?Number(pot):pot)+' BB'))
          decisions++
          alternatives+=labels.length
        }
        assert.ok((await table.innerText()).includes(paid))
      }
      assert.deepEqual(errors,[])
      console.log({language,width,hands:8,decisions,alternatives})
      await page.close()
    }
  } finally { await browser.close() }
}
run().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1}).finally(()=>server.kill())
