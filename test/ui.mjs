// Plays the page in a real browser: node test/ui.mjs. Add a word to run only the parts whose name has it.
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {ok} from './lib.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const PAGE = new URL('../web/index.html', import.meta.url).href
const browser = await chromium.launch()
const PHONE = {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}

const open = async (options = {}) => {
  const page = await (await browser.newContext({viewport: {width: 1200, height: 800}, ...options})).newPage()
  page.errors = []
  page.on('pageerror', e => page.errors.push(e.message))
  await page.route(/^https?:/, r => r.abort())   // the page has to work without its fonts
  await page.goto(PAGE)
  await says(page, 'Your move first')
  return page
}
/** Waits until the coach's panel shows something. */
const says = (page, pattern) => page.waitForFunction(p => new RegExp(p).test(document.getElementById('coach').innerText), pattern, {timeout: 10000})
  .catch(async () => { throw Error(`expected "${pattern}", the coach says: ${await page.innerText('#coach')}`) })
const move = async (page, m) => {
  await page.click(`[data-s=${m.slice(0, 2)}]`); await page.click(`[data-s=${m.slice(2, 4)}]`)
  if (m[4]) await page.click(`#promo [data-k=${m[4]}]`)
}
/** Reloads with a saved game that starts from this position. */
const set_up = async (page, fen, more = {}) => {
  // The page must not save after that: the computer's answer to the last move may still be on its way.
  await page.evaluate(g => { localStorage.setItem('chess-coach', JSON.stringify(g)); Storage.prototype.setItem = () => {} },
    {fens: [fen], log: [], side: fen.split(' ')[1], level: '1', flip: false, paused: null, note: null, ...more})
  await page.reload(); await says(page, 'Your move')
}
const has = (page, square) => page.locator(`[data-s=${square}] svg`).count().then(n => n === 1)
const moves = page => page.locator('#moves li').count()
const FOOLS = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'   // g4 allows checkmate

const parts = {
  async game() {
    const p = await open()
    await move(p, 'e2e4'); await says(p, 'Black played')
    ok('the computer replies', await has(p, 'e4') && !await has(p, 'e2') && await moves(p) === 1)
    const a = await p.locator('[data-s=d2]').boundingBox(), b = await p.locator('[data-s=d3]').boundingBox()
    await p.mouse.move(a.x + 30, a.y + 30); await p.mouse.down(); await p.mouse.move(b.x + 30, b.y + 30, {steps: 5}); await p.mouse.up()
    ok('a piece can be dragged', await has(p, 'd3') && await p.locator('#ghost').count() === 0)
    await says(p, 'd3'); await p.waitForFunction(() => !document.getElementById('hint').disabled)
    await p.mouse.move(a.x + 30, a.y + 110); await p.mouse.down(); await p.mouse.move(5, 5, {steps: 3}); await p.mouse.up()
    ok('a piece dropped off the board goes back', await has(p, 'd3') && await p.locator('.drag, #ghost').count() === 0)
    await p.reload(); await says(p, 'Carry on')
    ok('the game survives a reload', await moves(p) === 2)
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
  async advice() {
    const p = await open()
    await set_up(p, FOOLS)
    await move(p, 'g2g4'); await says(p, 'take your move back')
    ok('the game stops after a blunder', await moves(p) === 1 && await p.evaluate(() => document.activeElement.id === 'retract'))
    await p.reload(); await says(p, 'take your move back')
    ok('and still waits after a reload', true)
    await p.click('#better'); await says(p, 'is stronger')
    await p.click('#retract'); await says(p, 'Your move again')
    ok('the move can be taken back', await moves(p) === 0 && await has(p, 'g2') && !await has(p, 'g4'))
    await move(p, 'g2g4'); await says(p, 'take your move back'); await p.click('#keep'); await says(p, 'Checkmate')
    ok('playing on leads to checkmate', true)
    await p.click('#undo'); await says(p, 'Your move again')
    await p.click('#hint'); await says(p, 'nudge'); await p.click('#hint'); await says(p, 'Here is the move')
    ok('hints name the piece, then show the move', await p.locator('#arrows path').count() === 3)
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
  async expert() {
    const p = await open(PHONE)
    await p.selectOption('#level', '4'); await p.click('#new'); await says(p, 'Your move first')
    // Plays these moves, or any legal one when the computer has made the planned one impossible.
    const targets = () => p.evaluate(() => [...document.querySelectorAll('.sq.go')].map(b => b.dataset.s))
    let over = false
    for (const [i, m] of ['e2e4', 'g1f3', 'b1c3', 'd2d3', 'c1d2', 'a2a3', 'h2h3'].entries()) {
      const movable = await p.evaluate(() => [...document.querySelectorAll('.sq.mv')].map(b => b.dataset.s)), [from, to] = [m.slice(0, 2), m.slice(2, 4)]
      for (const s of [...movable.filter(s => s === from), ...movable.filter(s => s !== from)]) {
        await p.click(`[data-s=${s}]`)
        const can = await targets()
        if (can.length) { await p.click(`[data-s=${s === from && can.includes(to) ? to : can[0]}]`); break }
      }
      const ended = () => /Checkmate|Stalemate|draw/i.test(document.getElementById('head').innerText)
      await p.waitForFunction(n => document.querySelectorAll('#moves li').length === n && /Black played|take your move back|Checkmate/.test(document.getElementById('coach').innerText), i + 1)
      if (await p.isVisible('#keep')) await p.click('#keep')
      await p.waitForFunction(() => /Black played|Checkmate/.test(document.getElementById('coach').innerText) && (!document.getElementById('hint').disabled || !document.getElementById('choices').hidden || /Checkmate/.test(document.getElementById('coach').innerText)))
      if (over = await p.evaluate(ended)) break
    }
    ok('Expert plays on past the opening', over || await moves(p) >= 6)
    ok('the four levels fit a phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
  async motion() {
    const p = await open()
    const sliding = page => page.evaluate(() => document.getElementById('board').getAnimations({subtree: true}).length)
    await p.click('[data-s=e2]')
    // Watched from inside the page, as a slide can be over before a busy computer gets to ask about it.
    ok('a piece slides to its square', await p.evaluate(async () => {
      document.querySelector('[data-s=e4]').click()
      for (const end = performance.now() + 2000; performance.now() < end; await new Promise(requestAnimationFrame))
        if (document.getElementById('board').getAnimations({subtree: true}).length === 1) return true
      return false
    }))
    await says(p, 'Black played')
    await set_up(p, '4k3/p7/8/8/8/8/8/4K2R w K - 0 1')
    // Watched from before the move: the slide is over in a sixth of a second.
    const most = p.evaluate(async () => {
      let n = 0
      for (const end = performance.now() + 3000; performance.now() < end && n < 2; await new Promise(requestAnimationFrame)) n = Math.max(n, document.getElementById('board').getAnimations({subtree: true}).length)
      return n
    })
    await move(p, 'e1g1')
    ok('king and rook both slide when castling', await most === 2 && await has(p, 'f1'))
    await set_up(p, '7k/P7/8/8/8/8/8/K7 w - - 0 1')
    await move(p, 'a7a8q'); await says(p, 'a8=Q')
    ok('a pawn can be promoted', await has(p, 'a8'))
    const same = await p.evaluate(async () => { const b = document.querySelector('[data-s=h1]'); document.getElementById('flip').click(); document.getElementById('flip').click(); return b === document.querySelector('[data-s=h1]') })
    ok('squares are reused, not rebuilt', same)
    const q = await open({reducedMotion: 'reduce'})
    await move(q, 'e2e4')
    ok('nothing slides when reduced motion is on', await sliding(q) === 0 && await has(q, 'e4'))
    ok(`no errors ${[...p.errors, ...q.errors]}`, !p.errors.length && !q.errors.length)
  },
  async black_and_keyboard() {
    const p = await open({viewport: {width: 720, height: 900}})
    await p.selectOption('#side', 'b'); await p.click('#new'); await says(p, 'White played')
    ok('the board turns for Black', await p.locator('.sq').first().getAttribute('data-s') === 'h1')
    await p.focus('[data-s=e7]')
    for (const k of ['Enter', 'ArrowUp', 'ArrowUp', 'Enter']) await p.keyboard.press(k)
    ok('moves can be made with the keyboard', await has(p, 'e5'))
    await p.click('#new'); await says(p, 'White played'); await p.click('#new'); await p.click('#new'); await says(p, 'White played')
    ok('a new game can start at any moment', await moves(p) === 1)
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
  async phone() {
    const p = await open(PHONE)
    await p.tap('[data-s=g1]'); await p.tap('[data-s=f3]'); await says(p, 'Black played')
    ok('taps move a piece', await has(p, 'f3'))
    const a = await p.locator('[data-s=a2]').boundingBox(), b = await p.locator('[data-s=a3]').boundingBox(), touch = await p.context().newCDPSession(p)
    const at = r => [{x: r.x + 20, y: r.y + 20}], before = await p.evaluate(() => scrollY)
    await touch.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: at(a)})
    for (const y of [10, 25, 45]) await touch.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: a.x + 20, y: a.y + 20 - y}]})
    await touch.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: at(b)})
    await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
    ok('a finger can drag a piece without scrolling the page', await has(p, 'a3') && await p.evaluate(() => scrollY) === before)
    await says(p, 'a3')
    for (const width of [390, 360]) {
      await p.setViewportSize({width, height: 740})
      ok(`nothing sticks out at ${width} pixels wide`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
  async layout() {
    for (const [name, options] of [['wide', {}], ['phone', PHONE]]) {
      const p = await open(options)
      const off = await p.evaluate(() => [...document.querySelectorAll('button:not(.sq)')].filter(b => b.offsetParent && b.innerText && !b.closest('#book')).map(b => {
        const range = document.createRange(); range.selectNodeContents(b)
        const t = range.getBoundingClientRect(), r = b.getBoundingClientRect()
        return Math.max(Math.abs(t.x + t.width / 2 - r.x - r.width / 2), Math.abs(t.y + t.height / 2 - r.y - r.height / 2))
      }))
      ok(`${name}: button text is centred`, off.length > 5 && Math.max(...off) <= 1.5)
      const heights = await p.evaluate(() => [...document.querySelectorAll('#setup select, #setup button')].map(e => { const r = e.getBoundingClientRect(); return `${r.y}/${r.height}` }))
      ok(`${name}: the controls line up`, new Set(heights).size === 1)
      const small = await p.evaluate(() => [...document.querySelectorAll('button, select')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 38).length)
      ok(`${name}: everything is big enough to tap`, small === 0)
    }
  },
  async openings() {
    const p = await open()
    const learn = async id => { await p.click('#learn'); await p.click(`#book details:has([data-id=${id}]) summary`); await p.click(`#book [data-id=${id}]`) }
    await p.click('#learn')
    ok('every opening is on the list once', await p.evaluate(() => { const ids = [...document.querySelectorAll('#book [data-id]')].map(b => b.dataset.id); return ids.length === OPENINGS.length && new Set(ids).size === ids.length }))
    await p.click('#book summary >> text=against c4'); await p.click('#book [data-id=reversed-sicilian]'); await says(p, 'Play e5')
    ok('an opening for Black starts with the computer\'s move', await has(p, 'c4') && await p.locator('.sq').first().getAttribute('data-s') === 'h1')
    await p.selectOption('#side', 'w'); await p.click('#new'); await says(p, 'Your move first')
    await learn('italian'); await says(p, 'Play e4')
    await move(p, 'e2e4'); await says(p, 'Play Nf3')
    await move(p, 'b1c3'); await says(p, 'leaves the opening')
    await p.click('#retract'); await says(p, 'Play Nf3')
    await p.reload(); await says(p, 'Play Nf3')
    ok('the guide offers a way back, and survives a reload', true)
    for (const [m, next] of [['g1f3', 'Play Bc4'], ['f1c4', 'Play c3'], ['c2c3', 'Play d3'], ['d2d3', 'Play O-O'], ['e1g1', 'That\'s the opening']]) { await move(p, m); await says(p, next) }
    ok('an opening can be played to its end', /6 of 6/.test(await p.innerText('#guide')))
    await p.click('#recall'); await says(p, 'What comes next')
    ok('finishing a line remembers it', await p.evaluate(() => JSON.parse(localStorage.getItem('chess-coach-puzzles')).lines.italian === 1))
    ok('from memory, no arrow gives it away', await p.locator('#arrows path').count() === 0)
    await p.click('#hint'); await says(p, 'nudge'); await p.click('#hint'); await says(p, 'Play e4')
    await move(p, 'e2e4'); await says(p, 'Black claims'); await p.click('#show'); await says(p, 'Play Nf3'); await p.click('#stop'); await says(p, 'guide is off')
    await move(p, 'g1f3'); await says(p, 'Black played')
    ok('the guide can be stopped', await p.isHidden('#guide'))
    // The next time round, the computer picks a line that is still to learn.
    await p.click('#new'); await says(p, 'Your move first'); await learn('italian')
    for (const [m, next] of [['e2e4', 'Play Nf3'], ['g1f3', 'Play Bc4'], ['f1c4', 'Play d3']]) { await says(p, m === 'e2e4' ? 'Play e4' : 'Play'); await move(p, m); await says(p, next) }
    ok('the computer varies its replies', /Two Knights/.test(await p.innerText('#guide')) && await has(p, 'f6'))
    await p.reload(); await says(p, 'Play d3')
    for (const [m, next] of [['d2d3', 'Play O-O'], ['e1g1', 'Play Re1'], ['f1e1', 'You know 2 of 3 lines']]) { await move(p, m); await says(p, next) }
    await p.click('#more'); await says(p, 'Play e4')
    for (const [m, next] of [['e2e4', 'Play Nf3'], ['g1f3', 'Play Bc4'], ['f1c4', 'Play d4']]) { await move(p, m); await says(p, next) }
    ok('and goes on to the one after', await has(p, 'e7'))
    await p.click('#new'); await says(p, 'Your move first'); await learn('italian'); await says(p, 'Play e4'); await move(p, 'e2e4'); await says(p, 'Play Nf3')
    await move(p, 'f1a6'); await says(p, 'Blunder'); await p.click('#keep'); await says(p, 'Black played')
    ok('a blunder in the guide still gets advice', await p.isHidden('#guide'))
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
  async mistakes() {
    const p = await open()
    const stored = () => p.evaluate(() => JSON.parse(localStorage.getItem('chess-coach-mistakes')))
    const later = async () => { await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('chess-coach-mistakes')); m.forEach(x => x.due -= 5 * 864e5); localStorage.setItem('chess-coach-mistakes', JSON.stringify(m)) }); await p.reload(); await says(p, 'better move') }
    ok('nothing to practise at first', await p.isHidden('#practise') && await p.evaluate(() => document.querySelector('#theme [value=mine]').disabled))
    await set_up(p, FOOLS)
    await move(p, 'g2g4'); await says(p, 'take your move back'); await p.click('#retract'); await says(p, 'Your move again')
    ok('a mistake is remembered even when taken back', (await stored()).length === 1)
    await p.click('#practise'); await says(p, 'You played g4 here, a blunder')
    await move(p, 'g2g4'); await says(p, 'Your move is back')
    ok('the same mistake is wrong again, with the reason', /checkmate/.test(await p.innerText('#say')))
    await move(p, 'e2e4'); await says(p, 'more than one try')
    ok('it stays due after a wrong try', (await stored())[0].box === 0)
    await p.click('#again'); await says(p, 'Find a better move'); await move(p, 'b1c3'); await says(p, 'comes back tomorrow')
    ok('any good move is right, and puts it off', (await stored())[0].due > Date.now() + 8e7 && /0 to practise now, 1 later/.test(await p.innerText('#tally')))
    await p.click('#again'); await says(p, 'Find a better move'); await move(p, 'b1c3'); await says(p, 'extra practice')
    ok('extra practice does not count twice', (await stored())[0].box === 1)
    await later(); await move(p, 'b1c3'); await says(p, 'in 3 days')
    await later(); await move(p, 'b1c3'); await says(p, 'learned this one')
    ok('right three times over the days means learned', /1 learned/.test(await p.innerText('#tally')))
    await p.click('#remove'); await says(p, 'checkmate in one')
    ok('one can be removed, and an empty list is no problem', (await stored()).length === 0)
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
  async review() {
    const p = await open()
    ok('no review before the first move', await p.isHidden('#review'))
    await set_up(p, FOOLS)
    await move(p, 'g2g4'); await says(p, 'take your move back'); await p.click('#keep'); await says(p, 'Checkmate')
    await p.click('#recap'); await says(p, 'Your move was a slip')
    ok('a finished game can be reviewed', /won by checkmate/.test(await p.innerText('#weight')) && await p.locator('#moments button').count() === 1)
    await p.click('#moments button'); await says(p, 'Blunder: g4')
    ok('a key moment shows the mistake and the better move', await has(p, 'g4') && await p.locator('#arrows path').count() === 3 && /is stronger/.test(await p.innerText('#key')))
    await p.keyboard.press('ArrowLeft'); await says(p, 'The start')
    ok('the arrow keys step through the game', await has(p, 'g2') && await p.isDisabled('#prev'))
    const box = await p.locator('#graph').boundingBox()
    await p.mouse.click(box.x + box.width - 2, box.y + 40); await says(p, 'The computer played Qh4#')
    ok('the graph jumps to a move', await has(p, 'h4'))
    await p.click('#slip'); await says(p, 'Blunder: g4'); await p.click('#retry'); await says(p, 'Your move')
    ok('a mistake can be tried again', await has(p, 'g2') && await moves(p) === 0 && await p.isHidden('#steps'))
    await p.reload(); await says(p, 'Your move'); await p.click('#whole'); await says(p, 'Checkmate')
    ok('and the full game is still there', await moves(p) === 1)
    await p.click('#new'); await says(p, 'Your move first')
    await move(p, 'e2e4'); await says(p, 'Black played')
    await p.click('#review'); await says(p, 'in review'); await p.click('#leave'); await says(p, 'Carry on')
    await move(p, 'd2d3'); await says(p, 'Black played')
    ok('a game can go on after a look back', await moves(p) === 2)
    await p.click('#review'); await p.click('#to-puzzles'); await says(p, 'your move'); await p.click('#to-play'); await says(p, 'Carry on')
    ok('leaving halfway loses nothing', await moves(p) === 2 && await p.isHidden('#report'))
    const q = await open(PHONE)
    await q.tap('[data-s=e2]'); await q.tap('[data-s=e4]'); await says(q, 'Black played'); await q.tap('#review'); await says(q, 'in review')
    ok('the review fits a phone', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    ok(`no errors ${[...p.errors, ...q.errors]}`, !p.errors.length && !q.errors.length)
  },
  async endgames() {
    const p = await open()
    await move(p, 'e2e4'); await says(p, 'Black played')
    await p.click('#to-end'); await says(p, 'Checkmate takes 2 moves')
    await move(p, 'b7e7'); await says(p, 'would have been 1 move faster')
    await p.reload(); await says(p, 'Checkmate takes 2 moves')
    const all = await p.evaluate(() => ENDGAMES)
    ok('every lesson is listed', await p.locator('#course button').count() === all.length)
    await move(p, 'b7g7').catch(() => {}); await says(p, 'can simply take your queen'); await says(p, 'Your move is back')
    ok('a move that throws the win away is put back', await has(p, 'b7'))
    await move(p, 'f5g6'); await says(p, 'Checkmate takes 1 move '); ok('best play is recognised', /^Best: Kg6/.test(await p.innerText('#head')))
    await p.keyboard.press('Escape')
    const mate = await p.evaluate(() => document.querySelector('[data-s=f8] svg') ? 'b7f7' : 'b7g7')
    await move(p, mate); await says(p, 'nothing is faster')
    ok('finishing a lesson counts', /^1 of/.test(await p.innerText('#tally')))
    await p.click('#next'); await says(p, 'The whole job|the whole job')
    // Plays a lesson with nothing but hints.
    const by_hints = async id => {
      await p.click(`#course [data-id=${id}]`); await p.waitForFunction(id => document.querySelector('#course [aria-current]').dataset.id === id && !document.getElementById('hint').disabled, id)
      for (let n = 0; n < 45 && await p.isHidden('#solved'); n++) {
        await p.click('#hint'); await says(p, 'Look at your'); await p.click('#hint'); await says(p, 'Here is the move')
        const san = (await p.innerText('#say')).match(/^Play (\S+)\. /)[1]
        const m = await p.evaluate(async () => { const d = document.querySelector('#arrows path').getAttribute('d').match(/[\d.]+/g).map(Number), flip = document.querySelector('.sq').dataset.s === 'h1'
          const paths = [...document.querySelectorAll('#arrows path')].map(x => x.getAttribute('d').match(/-?[\d.]+/g).map(Number)), [x, y, u, v] = paths[0], tip = paths[2], len = Math.hypot(u - x, v - y)
          const name = (a, b) => 'abcdefgh'[flip ? 7 - Math.floor(a) : Math.floor(a)] + (flip ? Math.floor(b) + 1 : 8 - Math.floor(b))
          return name(x - (u - x) / len * .3, y - (v - y) / len * .3) + name(tip[0] + (u - x) / len * .08, tip[1] + (v - y) / len * .08) })
        await move(p, m + (/=Q/.test(san) ? 'q' : ''))
        await p.waitForFunction(() => !document.getElementById('hint').disabled || !document.getElementById('solved').hidden)
      }
      return p.innerText('#coach')
    }
    ok('hints lead to checkmate with a rook', /Checkmate!/.test(await by_hints('end-rook-finish')))
    ok('hints lead to a new queen', /Your pawn made it/.test(await by_hints('end-opposition')))
    ok('hints lead to a draw as Black', /You saved it/.test(await by_hints('end-corner')))
    ok('but being shown a move does not count', /^1 of/.test(await p.innerText('#tally')))
    await p.click('#course [data-id=end-hold]'); await says(p, 'Your aim is a draw'); await move(p, 'e6e7'); await says(p, 'Your move is back')
    ok('a lost draw says why', /White answers/.test(await p.innerText('#say')))
    await p.reload(); await says(p, 'Your aim is a draw')
    ok('the lesson and progress survive a reload', /^1 of/.test(await p.innerText('#tally')))
    await p.click('#to-puzzles'); await says(p, 'your move'); await p.click('#to-end'); await says(p, 'Your aim is a draw'); await p.click('#to-play'); await says(p, 'Carry on')
    ok('the game is still there afterwards', /e4/.test(await p.innerText('#moves')))
    const q = await open(PHONE)
    await q.setViewportSize({width: 360, height: 740}); await q.tap('#to-end'); await says(q, 'Checkmate takes 2')
    ok('the lessons fit a phone', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    ok(`no errors ${[...p.errors, ...q.errors]}`, !p.errors.length && !q.errors.length)
  },
  async daily() {
    const p = await open()
    const at = date => p.clock.setFixedTime(new Date(`${date}T10:00`)), tally = () => p.innerText('#tally')
    const kept = name => p.evaluate(name => JSON.parse(localStorage.getItem(`chess-coach-${name}`)), name)
    // Solves whatever is on the board: a puzzle by its line, a mistake by its best move.
    const solve = async () => {
      const line = await p.evaluate(() => { const id = document.querySelector('#dots [aria-current]').dataset.id
        return PUZZLES.find(z => z.id === id)?.line || [JSON.parse(localStorage.getItem('chess-coach-mistakes')).find(m => m.id === id).best] })
      await says(p, 'your move|Find a better move')
      for (let i = 0; i < line.length; i += 2) { await move(p, line[i]); await says(p, i + 1 < line.length ? 'What now' : 'Solved|Right') }
    }
    await at('2026-03-27')
    await p.evaluate(fen => localStorage.setItem('chess-coach-mistakes', JSON.stringify([{id: fen.split(' ').slice(0, 4).join(' '), fen, best: 'e2e4', san: 'g4', rating: 'blunder', box: 0, due: 5}])), FOOLS)
    await p.reload(); await says(p, 'Your move first')
    ok('the tab shows that today isn\'t done', await p.locator('#to-day.due').count() === 1 && /not done/.test(await p.getAttribute('#to-day', 'aria-label')))
    await move(p, 'e2e4'); await says(p, 'Black played')
    await p.click('#to-day'); await says(p, 'You played g4 here')
    ok('a day starts with your own mistake', /^0 of 5/.test(await tally()) && await p.isHidden('#pick') && await p.locator('#dots button').count() === 5)
    await solve(); await says(p, 'comes back tomorrow')
    ok('solving it counts for both', /^1 of 5/.test(await tally()) && (await kept('mistakes'))[0].box === 1)
    await p.click('#next'); await says(p, 'your move'); await p.click('#solve'); await says(p, 'comes back another day')
    ok('one that needed help is done for today, but not solved', /^2 of 5/.test(await tally()) && !Object.keys((await kept('puzzles')).won).length)
    const helped = Object.keys((await kept('puzzles')).back)[0], set = (await kept('puzzles')).day.ids.join()
    await p.click('#next'); await says(p, 'your move'); await p.reload(); await says(p, 'your move')
    ok('the set survives a reload', /^2 of 5/.test(await tally()) && (await kept('puzzles')).day.ids.join() === set)
    // A puzzle from today's set counts when it's solved among the other puzzles, too.
    const third = await p.evaluate(() => document.querySelector('#dots [aria-current]').dataset.id)
    await p.click('#to-puzzles'); await says(p, 'your move'); await p.evaluate(id => document.querySelector(`#dots [data-id="${id}"]`).click(), third); await solve()
    await p.click('#to-day'); await says(p, 'your move')
    ok('puzzles solved elsewhere count too', /^3 of 5/.test(await tally()))
    await solve(); await p.click('#next'); await solve(); await says(p, 'practice done for today')
    ok('the day ends with all five', /^5 of 5/.test(await tally()) && await p.isHidden('#next') && await p.isVisible('#onward') && await p.locator('#to-day.due').count() === 0 && await p.locator('#week .won').count() === 1)
    await p.click('#onward'); await says(p, 'Carry on')
    ok('and leads back to the game', /e4/.test(await p.innerText('#moves')))
    await p.click('#to-day'); await says(p, 'extra practice')
    // The next day, with the page left open all night.
    await at('2026-03-28'); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await p.waitForFunction(() => /^0 of 5/.test(document.getElementById('tally').innerText)); await says(p, 'your move|You played')
    const ids = (await kept('puzzles')).day.ids
    ok('a new day brings a new set by itself, with the one that needed help', ids.includes(helped) && ids.join() !== set && /practised yesterday/.test(await p.innerText('#streak')))
    for (let i = 0; i < 5; i++) { await solve(); if (i < 4) await p.click('#next') }
    await says(p, '2 days in a row')
    ok('solved without help, it stops coming back', !(await kept('puzzles')).back[helped])
    await at('2026-03-30'); await p.reload(); await says(p, 'your move|You played')
    ok('a missed day ends the row', !/in a row/.test(await p.innerText('#streak')) && await p.locator('#week .won').count() === 2)
    // A mistake can drop off the list. If it was the last one left, the day is finished.
    await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('chess-coach-puzzles')); d.day.ids[0] = 'gone'; for (const id of d.day.ids.slice(1)) d.day.won[id] = 1; localStorage.setItem('chess-coach-puzzles', JSON.stringify(d)) })
    await p.reload(); await says(p, 'extra practice')
    ok('a mistake that is gone doesn\'t leave the day unfinished', /^4 of 4/.test(await tally()) && await p.locator('#week .won').count() === 3 && await p.locator('#to-day.due').count() === 0)
    const q = await open(PHONE)
    for (const width of [390, 360, 320]) {
      await q.setViewportSize({width, height: 740}); await q.tap('#to-day'); await says(q, 'your move')
      ok(`daily practice fits a phone ${width} pixels wide`, await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth && new Set([...document.querySelectorAll('#mode button')].map(b => b.offsetTop)).size === 1))
    }
    ok(`no errors ${[...p.errors, ...q.errors]}`, !p.errors.length && !q.errors.length)
  },
  async level() {
    const p = await open(PHONE), shown = () => p.evaluate(() => document.getElementById('level').selectedOptions[0].textContent)
    const skill = () => p.evaluate(() => JSON.parse(localStorage.getItem('chess-coach-puzzles')).skill), mate = '6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1'
    ok('a new player starts at a level of their own', await shown() === 'My level (6)' && /level 6 of 20/.test(await p.innerText('#coach')))
    const mine = {level: 'me', step: 6, fair: true}
    await set_up(p, mate, mine); await move(p, 'e1e8'); await says(p, 'You win!'); await says(p, 'That was level 6 of 20. Your next game is at level (9|10)')
    const won = await skill()
    ok('a win moves it up', won.at > 8 && won.games === 1)
    await p.reload(); await says(p, 'That was level 6'); await p.click('#undo'); await says(p, 'Your move again'); await move(p, 'e1e8'); await says(p, 'You win!')
    ok('a game counts once', (await skill()).games === 1)
    await p.click('#new'); await says(p, 'at level (9|10) of 20')
    await move(p, 'e2e4'); await says(p, 'Black played')
    ok('the computer replies at that level', /My level \((9|10)\)/.test(await shown()))
    // Giving up a lost game counts, but only a long one.
    const lost = {...mine, log: Array.from({length: 20}, () => ({squares: 'a2a3', san: 'a3', rating: 'good'})), fens: Array.from({length: 21}, (_, i) => `qqq1k3/8/${i < 20 ? `${i % 8 || ''}P${7 - i % 8 || ''}` : '8'}/8/${i > 7 && i < 16 ? 'P7' : i > 15 && i < 20 ? '1P6' : '8'}/8/8/4K3 w - - 0 30`)}
    await set_up(p, mate, lost); await p.click('#new'); await says(p, 'Your move first')
    await p.waitForFunction(() => /My level \([1-7]\)/.test(document.getElementById('level').selectedOptions[0].textContent))
    ok('giving up a lost game moves it down', true)
    await set_up(p, mate, {...mine, level: '2'}); await move(p, 'e1e8'); await says(p, 'You win!')
    ok('a fixed level leaves it alone', !/That was level/.test(await p.innerText('#coach')))
    const q = await open({...PHONE, viewport: {width: 360, height: 740}})
    ok('even level 20 fits a narrow phone on one row, with room to spare', await q.evaluate(async () => {
      await document.fonts.ready
      document.getElementById('level').firstElementChild.textContent = 'My level (20)'
      return document.documentElement.scrollWidth <= innerWidth && document.getElementById('new').getBoundingClientRect().right <= innerWidth - 26 && new Set([...document.querySelectorAll('#setup select, #setup button')].map(e => e.getBoundingClientRect().y)).size === 1
    }))
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
  async stats() {
    const p = await open(PHONE), text = id => p.innerText(`#${id}`), day = 864e5
    await p.click('#to-stats')
    ok('a new player sees that there is nothing yet', /Nothing here yet/.test(await text('stats')) && await p.locator('#here-part').isHidden())
    await p.keyboard.press('Escape')
    ok('Escape closes it, back on the button', !await p.evaluate(() => document.getElementById('stats').open) && await p.evaluate(() => document.activeElement.id) === 'to-stats')
    // A real finished game goes into the history: a slip that's taken back, then the checkmate.
    const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', NEAR = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
    await set_up(p, START, {level: 'me', step: 6, fair: true, fens: [START, START.replace(' w ', ' b '), NEAR], log: [{squares: 'e2e4', san: 'e4', rating: 'good'}, {squares: 'e7e5', san: 'e5'}]})
    await move(p, 'h5h7'); await says(p, 'take your move back'); await p.click('#retract'); await says(p, 'Your move again')
    await move(p, 'h5f7'); await says(p, 'You win!')
    const past = () => p.evaluate(() => { document.getElementById('to-stats').click(); return [...document.querySelectorAll('#stats-rows tr')].map(r => r.textContent) })
    const rows = await past()
    ok(`the game is in the list, with the slip that was taken back: ${rows}`, rows.length === 1 && /Level 6Won1 in 2$/.test(rows[0]))
    ok('the level chart starts, up to the next game', /Your next game is at level (9|10)/.test(await text('level-plot')))
    await p.click('#stats-close'); await p.click('#undo'); await says(p, 'Your move again'); await move(p, 'h5f7'); await says(p, 'You win!')
    ok('winning it twice counts once', (await past()).length === 1)
    // A longer history, and games from elsewhere.
    const q = await open({...PHONE, viewport: {width: 340, height: 700}}), t = Date.now()
    await q.evaluate(([t, day]) => {
      const past = Array.from({length: 24}, (_, i) => ({t: t - (24 - i) * day, r: [1, 0, .5, null][i % 4], n: 30, b: i < 14 ? 6 : 1, l: i % 5 ? 'me' : '3', ...i % 5 && {s: 1 + i % 20}}))
      const games = Array.from({length: 3}, (_, i) => ({id: `x${i}`, white: 'me', black: '<img src=x onerror=alert(1)>', side: 'w', result: '0-1', date: '2026-12-0' + (i + 1), time: '', start: '', moves: ['e4'], found: 3, length: 60}))
      localStorage.setItem('chess-coach-puzzles', JSON.stringify({theme: 'all', won: {}, lines: {}, days: {}, back: {}, skill: {at: 7, games: 24}, past}))
      localStorage.setItem('chess-coach-games', JSON.stringify({site: 'lichess', name: 'me', games})); Storage.prototype.setItem = () => {}
    }, [t, day])
    await q.reload(); await says(q, 'Your move first'); await q.click('#to-stats')
    ok('the trend is put in words', /Getting better: 0.3 in every 10 moves over your last 10 games, and 2.0 in the 10 before/.test(await q.innerText('#here-says')))
    ok('games are drawn', await q.locator('#here-plot b').count() === 24 && await q.locator('#away-plot b').count() === 3)
    const reads = () => q.innerText('#here-plot .reads'), last = await reads()
    await q.focus('#here-plot input'); await q.keyboard.press('ArrowLeft'); const second = await reads()
    ok('the arrow keys step through the games', second !== last && await q.getAttribute('#here-plot input', 'aria-valuetext') === second)
    const box = await q.locator('#here-plot .plot').boundingBox(); await q.touchscreen.tap(box.x + 3, box.y + 60)
    ok('a tap picks a game', /6 mistakes in 30 moves/.test(await reads()) && await q.locator('#here-plot b.on').count() === 1)
    await q.click('#stats-list summary')
    ok('names from elsewhere are only text', await q.locator('#stats img').count() === 0 && await q.locator('#stats-rows tr').count() === 27)
    ok('it fits a small phone', await q.evaluate(() => { const d = document.getElementById('stats'); return d.scrollWidth <= d.clientWidth && document.documentElement.scrollWidth <= innerWidth }))
    ok(`no errors ${p.errors} ${q.errors}`, !p.errors.length && !q.errors.length)
  },
  async clock() {
    const p = await open(PHONE), START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const left = () => p.evaluate(() => [...document.querySelectorAll('#clock b')].map(b => b.textContent)), hidden = id => p.locator(`#${id}`).isHidden(), secs = s => s.split(':').reduce((m, x) => m * 60 + +x, 0)
    ok('without a clock there is none', await hidden('clock'))
    await p.click('#timing'); await says(p, 'How much time'); await p.click('[data-time="3+2"]'); await says(p, 'The clock starts once')
    ok('a clock can be picked', (await left()).join() === '3:00,3:00' && await p.innerText('#timing') === 'Clock: 3 min + 2 sec')
    await p.waitForTimeout(400)
    ok('it stands still before the first moves', (await left()).join() === '3:00,3:00')
    await move(p, 'e2e4'); await says(p, 'Black played'); await p.waitForTimeout(1200)
    ok('then the player\'s time runs', secs((await left())[0]) < 180 && await p.evaluate(() => document.querySelector('#clock .on b') === document.querySelector('#clock b')))
    ok('there are no hints or take-backs', await hidden('hint') && await hidden('undo') && await hidden('review'))
    await p.click('#to-stats'); const then = await left(); await p.waitForTimeout(1200)
    ok('it stops while the player looks elsewhere', (await left()).join() === then.join())
    await p.click('#stats-close'); await p.click('#to-puzzles'); await says(p, 'your move')
    ok('puzzles have no clock', await hidden('clock')); await p.click('#to-play'); await says(p, 'Carry on')
    ok('and the game keeps its time', Math.abs(secs((await left())[0]) - secs(then[0])) <= 1)
    // Seconds are added with a move, and a blunder doesn't stop the game.
    const clock = (you, them, add = 0) => ({id: '5+3', add, left: {w: you, b: them}}), row = (fen, n = 2) => ({fens: Array(n).fill(START).concat(fen), log: Array.from({length: n}, () => ({squares: 'a2a3', san: 'a3', rating: 'good'}))})
    const BAD = 'rnbqkbnr/ppp2ppp/8/3pp3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3'
    await set_up(p, BAD, {...row(BAD), clock: clock(100000, 100000, 3000)})
    await move(p, 'd1h5'); await p.waitForFunction(() => /^1:4[0-3]$/.test(document.querySelector('#clock b').textContent))
    await says(p, 'Black played'); await move(p, 'h5h7'); await says(p, 'Black played')
    ok('seconds are added, and a blunder doesn\'t stop the game', await hidden('choices') && await p.locator('#moves b').count() === 0)
    // Out of time.
    await set_up(p, BAD, {...row(BAD), level: 'me', step: 6, fair: true, slips: 2, tried: 12, clock: clock(900, 60000)})
    ok('it warns when time is short', await p.locator('#clock .low').count() === 1 && /10 seconds left/.test(await p.textContent('#clock-says')))
    await says(p, 'Out of time[^]*I counted 2 mistakes in your 12 moves[^]*That was level 6')
    ok('running out of time loses', (await left())[0] === '0:00.0' && await p.locator('.sq.mv').count() === 0)
    await p.click('#recap'); await says(p, 'in review')
    ok('the review follows, with the marks', await hidden('clock') && !await p.locator('#retry').isHidden())
    await p.click('#leave'); await says(p, 'Out of time')
    const EVEN = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'
    await set_up(p, EVEN, {...row(EVEN), clock: clock(500, 60000)}); await says(p, 'A draw[^]*enough pieces left')
    ok('it\'s a draw if the computer couldn\'t have won', true)
    const THEIRS = '4k3/4p3/8/8/8/8/4P3/4K3 b - - 0 1'
    await p.evaluate(() => 0); const q = await open(PHONE)
    await q.evaluate(g => { localStorage.setItem('chess-coach', JSON.stringify(g)); Storage.prototype.setItem = () => {} }, {...row(THEIRS), side: 'w', level: '1', flip: false, paused: null, note: null, clock: clock(60000, 120)})
    await q.reload(); await says(q, 'You win on time')
    ok('the computer can run out too', true)
    ok('it fits a phone', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    ok(`no errors ${p.errors} ${q.errors}`, !p.errors.length && !q.errors.length)
  },
  async times() {
    const p = await open(PHONE)
    // A game from Lichess that rushes into a blunder, after one long think.
    const san = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7 Bh6 gxh6'.split(' '), took = [0, 0, 5, 5, 6, 5, 5, 5, 6, 5, 5, 5, 40, 5, 5, 5, 6, 5, 5, 5, 5, 5, 1, 5]
    const left = [180, 180], pgn = san.map((m, i) => { left[i % 2] -= took[i]; return `${i % 2 ? '' : `${i / 2 + 1}. `}${m} { [%clk 0:0${Math.floor(left[i % 2] / 60)}:${String(left[i % 2] % 60).padStart(2, '0')}] }` }).join(' ')
    await p.click('#bring summary'); await p.fill('#name', 'Ann')
    await p.fill('#pgn', `[White "Ann"]\n[Black "Bob"]\n[Result "0-1"]\n[TimeControl "180+0"]\n\n${pgn} 0-1`); await p.click('#ask-text [type=submit]')
    await p.waitForFunction(() => /checked/.test(document.getElementById('got').textContent), null, {timeout: 20000})
    await p.click('#games button'); await says(p, 'Your game against Bob')
    const text = await p.innerText('#time-says')
    ok(`the review says where the time went: ${text}`, /usually took about 5 seconds/.test(text) && /played in half that or less/.test(text))
    ok('with a bar for each move, mistakes in red', await p.locator('#spent i').count() === 11 && await p.locator('#spent .slip').count() >= 1)
    const thinks = await p.innerText('#thinks')
    ok('the rushed mistake and the long think are listed', /Bh6 \?\??\s+Rushed: you took 1 second/.test(thinks) && /7\. Bb3\s+Your longest think: 40 seconds/.test(thinks))
    await p.click('#thinks button >> nth=0'); await p.waitForFunction(() => /You took 40 seconds, with 1:59 left|You took 40 seconds/.test(document.getElementById('weight').textContent))
    ok('each leads to its move', await p.evaluate(() => document.querySelector('#moves [aria-current]').textContent) === 'Bb3')
    const box = await p.locator('#spent').boundingBox(); await p.touchscreen.tap(box.x + box.width * 23 / 24, box.y + 60)
    await p.waitForFunction(() => /Bh6/.test(document.getElementById('weight').textContent)); ok('the bars can be tapped', true)
    ok('it fits a phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (process.env.SHOT) { await p.evaluate(() => document.getElementById('report').scrollIntoView()); await p.screenshot({path: process.env.SHOT}) }
    // Habits over all games. A game that was checked before it had clock times is checked again, without collecting anew.
    const known = () => p.evaluate(() => [JSON.parse(localStorage.getItem('chess-coach-mistakes')).length, JSON.parse(localStorage.getItem('chess-coach-games')).games[0].bad?.join()])
    const had = await known()
    await p.click('#to-stats')
    ok('one game is too few for habits', /From 1 game with a clock\. A few more/.test(await p.innerText('#habit-says')) && /^Quick/.test(await p.innerText('#kinds'))); await p.click('#stats-close'); await p.click('#leave'); await says(p, 'Your move')
    await p.evaluate(() => {
      const all = JSON.parse(localStorage.getItem('chess-coach-games')), {bad, clocks, control, ...x} = all.games[0]
      const puzzles = JSON.parse(localStorage.getItem('chess-coach-puzzles')), t = Date.now() - 1e8
      localStorage.setItem('chess-coach-games', JSON.stringify({...all, games: [x]})); localStorage.setItem('chess-coach-mistakes', '[]')
      localStorage.setItem('chess-coach-puzzles', JSON.stringify({...puzzles, past: [1, 2, 3].map(i => ({t: t + i, r: 0, n: 40, b: 8, l: '2', c: '5+0', h: [15, 5, 20, 2, 5, 1, 70]}))}))
      Storage.prototype.setItem = new Proxy(Storage.prototype.setItem, {apply: (f, me, a) => window.closing ? 0 : Reflect.apply(f, me, a)}); window.closing = true
    })
    await p.reload(); await says(p, 'Your move'); await p.click('#to-stats')
    ok('habits are put in words', /From 3 games with a clock\. Rushing costs you: your quick moves go wrong 3\.3 times as often/.test(await p.innerText('#habit-says')) && /In 3 of the 3 you lost, you had more than half/.test(await p.innerText('#habit-more')))
    await p.click('#stats-close')
    if (!await p.evaluate(() => document.getElementById('bring').open)) await p.click('#bring summary')
    await p.fill('#name', 'Ann'); await p.fill('#pgn', `[White "Ann"]\n[Black "Bob"]\n[Result "0-1"]\n[TimeControl "180+0"]\n\n${pgn} 0-1`); await p.click('#ask-text [type=submit]')
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('chess-coach-games')).games[0].bad, null, {timeout: 20000})
    ok('an older game gets its clock times, and its mistakes stay as they are', had[0] === 1 && (await known()).join() === `0,${had[1]}`)
    await p.click('#to-stats'); ok('and counts towards habits', /From 4 games/.test(await p.innerText('#habit-says')))
    if (process.env.SHOT) { await p.evaluate(() => document.getElementById('habit-says').parentElement.scrollIntoView()); await p.screenshot({path: process.env.SHOT.replace('.png', '2.png')}) }
    // A game played here: each move's time is kept.
    const q = await open()
    await q.click('#timing'); await q.click('[data-time="5+3"]'); await move(q, 'e2e4'); await says(q, 'Black played'); await q.waitForTimeout(1100)
    await move(q, 'd2d3'); await q.waitForFunction(() => JSON.parse(localStorage.getItem('chess-coach')).log.length === 4)
    const log = await q.evaluate(() => JSON.parse(localStorage.getItem('chess-coach')).log)
    ok(`moves keep the time they took: ${log.map(m => m.ms)}`, log[1].ms === undefined && log[2].ms >= 1000 && log[2].ms < 4000 && Math.abs(log[2].left - (303000 - log[2].ms)) < 50 && log[3].ms >= 200)
    ok(`no errors ${p.errors} ${q.errors}`, !p.errors.length && !q.errors.length)
  },
  async safety() {
    const p = await open(PHONE)
    // The same draw every time.
    await p.addInitScript(() => { let n = 7; Math.random = () => (n = n * 16807 % 2147483647) / 2147483647 }); await p.reload(); await says(p, 'Your move first')
    ok('the drill isn\'t pushed on anyone without games', await p.isHidden('#to-safe'))
    // A game with a real slip in it: 5. Nxe5 loses a knight.
    const pgn = '[White "Ann"]\n[Black "Bob"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 6. Bg5 h6 7. Bh4 g5 8. Bg3 Bg4 9. Nxg5 Bxd1 10. h3 hxg5 11. Rxd1 Qe7 12. Nc3 O-O-O 0-1'
    await p.click('#bring summary'); await p.fill('#name', 'Ann'); await p.fill('#pgn', pgn); await p.click('#ask-text [type=submit]')
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('chess-coach-games') || '{}').games?.[0]?.bad, null, {timeout: 20000})
    await p.click('#to-puzzles'); await says(p, 'Find'); await p.click('#to-safe')
    const score = () => p.evaluate(() => JSON.parse(localStorage.getItem('chess-coach-puzzles')).safe)
    // The page keeps the answer to itself, so the test asks its own copy of the engine.
    const {coach} = await import('./lib.mjs'), ask = await coach(), kinds = {}
    let own = 0
    for (let i = 0; i < 14; i++) {
      await says(p, 'about to play')
      const fen = await p.evaluate(() => {
        const on = [...document.querySelectorAll('#board [data-s]')].map(b => [b.dataset.s, b.getAttribute('aria-label')])
        return on.map(([s, l]) => [s, l.split(', ')[1]])
      })
      const at = Object.fromEntries(fen), CODE = {pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k'}, text = await p.innerText('#say'), white = text.includes('are White')
      const rows = [8, 7, 6, 5, 4, 3, 2, 1].map(r => [...'abcdefgh'].map(f => { const [c, k] = at[f + r].split(' '); return !k ? '1' : c === 'white' ? CODE[k].toUpperCase() : CODE[k] }).join('')).join('/')
      const pos = `${rows} ${white ? 'w' : 'b'} - - 0 1`, san = text.match(/play (\S+)\./)[1], m = ask('view', pos).moves.find(m => m.san.replace(/[+#]/, '') === san.replace(/[+#]/, ''))
      if (/against Bob/.test(await p.innerText('#key').catch(() => ''))) own++
      if (!m) { ok(`the move shown is one that can be played: ${san} in ${pos}`, false); break }
      const v = ask('safe', pos, m.squares), kind = v.falls.length ? 'loses' : 'safe'
      kinds[kind] = (kinds[kind] || 0) + 1
      if (i === 0 && process.env.SHOT) await p.screenshot({path: process.env.SHOT})
      const wrong = i === 2
      // A piece that lands in danger can be tapped where it stands now.
      if (kind === 'safe' ? wrong : !wrong) await p.click(`[data-s=${kind === 'safe' ? m.squares.slice(0, 2) : v.falls[0] === m.squares.slice(2) && i % 2 ? m.squares.slice(0, 2) : v.falls[0]}]`); else await p.click('#safe')
      await says(p, wrong ? 'will come back' : 'Right!'); await p.waitForFunction(() => !document.getElementById('next').offsetParent === false && document.getElementById('head').innerText && document.getElementById('say').innerText !== 'Watch.')
      if (kind === 'loses' && process.env.SHOT) await p.screenshot({path: process.env.SHOT.replace('.png', '2.png')})
      const s = await score()
      if (s.n !== i + 1 || s.right !== i + 1 - (i > 1)) { ok(`answer ${i + 1} is judged as the engine sees it: ${pos} ${san}`, false); break }
      if (i < 13) await p.click('#next')
    }
    const s = await score()
    ok(`answers are judged right, and there are both kinds: ${JSON.stringify(kinds)}`, s.n === 14 && s.right === 13 && kinds.safe > 1 && kinds.loses > 1)
    ok(`${own} come from your own game`, own >= 3)
    ok('a wrong one came back, and is done with', !s.back.length)
    ok('it keeps score', /13 of 14 right, the last 11 in a row/.test(await p.innerText('#tally')))
    ok('it fits a phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await p.reload(); await says(p, 'about to play')
    ok('it carries on after a reload', (await score()).n === 14)
    await p.click('#to-play'); await says(p, 'Your move first')
    ok('and the game is still there', await p.isHidden('#answer') && await p.isVisible('#hint'))
    ok(`no errors ${p.errors}`, !p.errors.length)
    // Without games it takes positions from openings.
    const q = await open()
    await q.click('#to-puzzles'); await says(q, 'Find'); await q.selectOption('#theme', 'safe'); await says(q, 'about to play')
    await q.focus('#safe'); await q.keyboard.press('Enter'); await says(q, 'Right!|will come back'); await q.waitForFunction(() => document.activeElement.id === 'next')
    await q.keyboard.press('Enter'); await says(q, 'about to play')
    ok('it works without games, and by keyboard', !q.errors.length)
  },
  async themes() {
    const p = await open()
    await p.click('#to-puzzles'); await says(p, 'Find')
    ok('themes are offered, with how many there are', await p.evaluate(() => [...document.querySelectorAll('#theme optgroup option')].every(o => / \(\d\d+\)$/.test(o.textContent)) && document.querySelectorAll('#theme optgroup option').length === 10))
    ok('nothing in common without mistakes', await p.isHidden('#common') && await p.isHidden('#idea'))
    await p.selectOption('#theme', 'fork'); await says(p, 'Find')
    ok('a theme is explained', /two things at once/.test(await p.innerText('#idea')))
    const fork = await p.evaluate(() => PUZZLES.find(z => z.also?.includes('fork')))
    for (let i = 0; i < fork.line.length; i += 2) { await move(p, fork.line[i]); await says(p, i + 2 < fork.line.length ? 'Keep going' : 'Solved!') }
    ok('and named once solved', /Themes?: .*fork/.test(await p.innerText('#coach')) && /^1 of/.test(await p.innerText('#tally')))
    await p.reload(); await says(p, 'Find')
    ok('the choice is kept', await p.inputValue('#theme') === 'fork')
    // Three real mistakes from before themes existed: they are named in the background.
    await p.evaluate(() => {
      const fens = ['5rk1/1pq3p1/2np3p/p1p5/2PpNr2/PP1P3P/4B1P1/1R1Q1R1K w - - 5 26', 'r1b1kb1r/ppqnpp1p/2p5/3P4/3PP2B/P3nNP1/1P1N1P1P/R2QKB1R w KQk - 1 11', 'r1b2rk1/ppq1pp1p/2P4b/4P3/4P2B/P1Q1nNP1/1P1NBP1P/R3K2R w KQ - 5 16']
      const rows = [[fens[1], 'f2e3', 'Qc1'], [fens[2], 'f2e3', 'h3'], ['4k3/8/8/3r4/8/2N5/8/4K3 w - - 0 1', 'c3d5', 'Kf1']]
      localStorage.setItem('chess-coach-mistakes', JSON.stringify(rows.map(([fen, best, san]) => ({id: fen.split(' ').slice(0, 4).join(' '), fen, best, san, rating: 'blunder', box: 0, due: 1}))))
      const d = JSON.parse(localStorage.getItem('chess-coach-puzzles')); d.day = null; localStorage.setItem('chess-coach-puzzles', JSON.stringify(d)); Storage.prototype.setItem = () => {}
    })
    await p.reload(); await p.waitForSelector('#habits button')
    ok('it says what mistakes have in common', /Hanging pieces\s+In 3 of 3 mistakes\. You missed 3/.test(await p.innerText('#habits')))
    await p.click('#to-day'); await says(p, 'Find a better move')
    ok('the daily set leans that way', /extra practice on hanging pieces/.test(await p.innerText('#idea')))
    await p.click('#habits button'); await says(p, 'Find')
    ok('and leads to puzzles on it', await p.inputValue('#theme') === 'free' && /simply take it/.test(await p.innerText('#idea')) && await p.isVisible('#pick'))
    const q = await open({...PHONE, viewport: {width: 360, height: 740}})
    await q.tap('#to-puzzles'); await q.selectOption('#theme', 'backrank'); await says(q, 'checkmate')
    ok('it fits a phone', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    ok(`no errors ${[...p.errors, ...q.errors]}`, !p.errors.length && !q.errors.length)
  },
  async games() {
    const p = await open()
    const got = pattern => p.waitForFunction(x => new RegExp(x).test(document.getElementById('got').textContent), pattern, {timeout: 15000}).catch(async () => { throw Error(`expected "${pattern}", got: ${await p.textContent('#got')}`) })
    const kept = () => p.evaluate(() => JSON.parse(localStorage.getItem('chess-coach-mistakes')) || []), asked = []
    const pgn = (id, white, black, result, moves, date) => `[Event "Rated blitz game"]\n[Site "https://lichess.org/${id}"]\n[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n[GameId "${id}"]\n[UTCDate "${date}"]\n[UTCTime "10:00:00"]\n[Variant "Standard"]\n\n${moves} ${result}\n`
    const headers = {'access-control-allow-origin': '*'}
    await p.route('https://lichess.org/**', r => { asked.push(r.request().url()); return r.request().url().includes('/user/Ann?') ? r.fulfill({headers, contentType: 'application/x-chess-pgn', body: [
      pgn('aaaa', 'Ann', '<b>Bob</b>', '0-1', '1. f3 { [%clk 0:03:00] } 1... e5 2. g4 Qh4#', '2026.12.20'), pgn('bbbb', 'Cy', 'ann', '1-0', '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#', '2026.12.21')].join('\n\n')}) : r.fulfill({status: 404, headers, body: '{}'}) })
    await move(p, 'e2e4'); await says(p, 'Black played')
    const home = await p.innerText('#moves')
    await p.click('#bring summary'); await p.fill('#name', 'no spaces, please'); await p.click('#get'); await got('has only letters')
    ok('a bad username isn\'t sent anywhere', !asked.length && await p.getAttribute('#name', 'aria-invalid') === 'true')
    await p.fill('#name', 'nobody'); await p.click('#get'); await got('doesn\'t know a player')
    await p.fill('#name', 'Ann'); await p.click('#get'); await got('All games checked. 2 new mistakes')
    ok('games are fetched and checked', await p.locator('#games button').count() === 2 && /^Lost against Cy/.test(await p.innerText('#games button >> nth=0')) && /1 mistake\./.test(await p.innerText('#games')))
    ok('names are shown as they are', /<b>Bob<\/b>/.test(await p.innerText('#games')) && await p.locator('#games b').count() === 0)
    ok('the game here is untouched', await p.innerText('#moves') === home)
    await p.click('#get'); await got('already have these games')
    await p.click('#to-day'); await says(p, 'here against (Cy|<b>Bob</b>), a blunder')
    ok('their mistakes come first in daily practice', true)
    // Opened from a puzzle, a game is shown in review, and closing it brings the player's own game back.
    await p.click('#games button >> nth=1'); await says(p, 'Your game against <b>Bob</b>')
    ok('a game can be reviewed', await p.locator('#moves li').count() === 2 && /Opponent/.test(await p.innerText('#graph')) && await p.getAttribute('#to-play', 'aria-pressed') === 'true')
    await p.click('#moments button >> text=g4'); await says(p, 'Blunder: g4'); await p.click('#forth'); await says(p, '<b>Bob</b> played Qh4#')
    await p.reload(); await says(p, 'Your game against <b>Bob</b>')
    ok('it is still there after a reload', await p.locator('#moves li').count() === 2)
    await p.click('#moments button >> text=g4'); await says(p, 'Blunder: g4'); await p.click('#retry'); await says(p, 'Your move')
    await move(p, 'e2e4'); await says(p, 'Black played'); await p.click('#whole'); await says(p, 'Your game against')
    ok('a mistake in it can be tried again against the computer', true)
    await p.click('#leave'); await says(p, 'Carry on')
    ok('and the player\'s own game is back', await p.innerText('#moves') === home)
    // By hand.
    const before = (await kept()).length
    if (!await p.evaluate(() => document.getElementById('bring').open)) await p.click('#bring summary')
    await p.fill('#pgn', 'hello there'); await p.click('#ask-text [type=submit]'); await got('can\'t find a game')
    await p.fill('#pgn', '1. e4 e5 2. Ke2 Nc6 3. Ng1f3 Nf6 4. Nxe5 Nxe5'); await p.click('#ask-text [type=submit]'); await got('Which side')
    await p.click('#who [data-side=w]'); await got('All games checked')
    ok('a pasted game asks which side was yours', (await kept()).length > before && await p.inputValue('#pgn') === '' && await p.isHidden('#who'))
    await p.setInputFiles('#pgn-file', {name: 'x.pgn', mimeType: 'text/plain', buffer: Buffer.from(['1. d4 d5 *', '1. d4 f5 *'].map((m, i) => `[White "${i ? 'Zed' : 'Di'}"]\n[Black "${i ? 'Di' : 'Zed2'}"]\n\n${m}`).join('\n\n'))}); await got('All games checked')
    ok('a file with several games finds your name by itself', await p.locator('#games button').count() === 5)
    // Closing the page halfway through.
    await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('chess-coach-games')); for (const g of d.games) delete g.found; localStorage.setItem('chess-coach-games', JSON.stringify(d)) })
    await p.reload(); await p.waitForFunction(() => JSON.parse(localStorage.getItem('chess-coach-games')).games.every(g => g.found !== undefined))
    ok('checking goes on after a reload', await p.inputValue('#name') === 'Ann')
    await p.click('#bring summary'); await p.unroute('https://lichess.org/**'); await p.click('#get'); await got('couldn\'t reach Lichess')
    await p.click('#clear'); ok('the list can be cleared, and the mistakes stay', await p.locator('#games button').count() === 0 && (await kept()).length > before)
    const q = await open({...PHONE, viewport: {width: 360, height: 740}})
    await q.tap('#own'); ok('it fits a phone', await q.evaluate(() => document.getElementById('bring').open && document.activeElement.id === 'name' && document.documentElement.scrollWidth <= innerWidth))
    ok(`no errors ${[...p.errors, ...q.errors]}`, !p.errors.length && !q.errors.length)
  },
  async backup() {
    const p = await open()
    await move(p, 'e2e4'); await says(p, 'Black played')
    await p.evaluate(() => {
      const fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'
      localStorage.setItem('chess-coach-mistakes', JSON.stringify([{id: fen.split(' ').slice(0, 4).join(' '), fen, best: 'e2e4', san: 'g4', rating: 'blunder', box: 1, due: 5}]))
      localStorage.setItem('chess-coach-puzzles', JSON.stringify({won: {'mate1-1': 1, 'win-2': 1}, lines: {italian: 1}, days: {'2026-01-05': 1}, skill: {at: 9, games: 1}, past: [{t: 1767000000000, r: 1, n: 20, b: 2, l: 'me', s: 6}]}))
    })
    await p.reload(); await says(p, 'Carry on')
    await p.click('#backup summary')
    const [saved] = await Promise.all([p.waitForEvent('download'), p.click('#write')])
    const text = readFileSync(await saved.path(), 'utf8')
    ok('a backup is saved with today\'s date', /^blood-chess-backup-\d{4}-\d\d-\d\d\.txt$/.test(saved.suggestedFilename()))
    const load = async (q, text) => {
      await q.evaluate(() => document.getElementById('kept').textContent = '')
      await q.setInputFiles('#file', {name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from(text)})
      await q.waitForFunction(() => document.getElementById('kept').textContent)
      return q.evaluate(() => document.getElementById('kept').textContent)
    }
    const q = await open(PHONE)
    const all = await load(q, text)
    ok(`another device gets all of it: ${all}`, /1 past game.*2 solved puzzles.*1 day of practice.*1 opening line.*1 mistake to practise.*your game/.test(all) && await has(q, 'e4') && await moves(q) === 1)
    ok('loading it again adds nothing', /already here/.test(await load(q, text)))
    await q.reload(); await says(q, 'Carry on')
    await q.click('#to-puzzles'); await says(q, 'your move')
    ok('and it stays', /^2 of/.test(await q.innerText('#tally')))
    const evil = JSON.parse(text), fen = evil.mistakes[0].fen
    evil.solved = ['mate1-3', '"><img src=x onerror=boom()>', '__proto__']; evil.lines = ['<b>']; evil.past = [{t: 1767000000001, r: 1, n: 20, b: 2, l: '<b>'}]; evil.days = ['<b>', '2999-01-01', '2026-13-01', 5]; evil.game.moves = [['e2e5', '<b>']]
    evil.mistakes = [{...evil.mistakes[0], san: '<img src=x>'}, {...evil.mistakes[0], fen: fen.replace('pppp', '<b>p')}, {...evil.mistakes[0], fen: fen.replace(' w ', ' b '), best: 'a1a8'}, null]
    ok('a tampered file brings in only what is real', /^Added 1 solved puzzle or lesson\.$/.test(await load(q, JSON.stringify(evil))) && await q.locator('main img').count() === 0)
    ok('other files are turned away', /isn't a Blood Chess backup/.test(await load(q, 'hello')) && /isn't/.test(await load(q, 'null')) && /isn't/.test(await load(q, '{"app":"x"}')))
    ok('the backup fits a phone', await q.evaluate(() => { document.getElementById('backup').open = true; return document.documentElement.scrollWidth <= innerWidth }))
    ok(`no errors ${[...p.errors, ...q.errors]}`, !p.errors.length && !q.errors.length)
  },
  async checks() {
    const p = await open(PHONE), said = () => p.innerText('#coach'), score = () => p.evaluate(() => JSON.parse(localStorage.getItem('chess-coach-puzzles')).guard)
    const saved = () => p.evaluate(() => (JSON.parse(localStorage.getItem('chess-coach-mistakes')) || []).length)
    ok('the safety check is off at first', await p.innerText('#watch') === 'Safety check: off')
    if (process.env.SHOT) await p.screenshot({path: process.env.SHOT.replace('.png', '0.png')})
    await p.click('#watch'); await says(p, 'Safety check is on'); await p.click('#new'); await says(p, 'Your move first')
    ok('once on, it stays on for new games', await p.innerText('#watch') === 'Safety check: on')
    // Nxe5 loses the knight to Nxe5.
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', game = {fens: [fen], log: [], side: 'w', level: '1', flip: false, paused: null, note: null, check: true}
    const begin = async (more = {}, luck = .9) => {
      await p.evaluate(g => localStorage.setItem('chess-coach', JSON.stringify(g)), {...game, ...more})
      await p.goto('about:blank'); await p.goto(PAGE); await says(p, 'Your move'); await p.evaluate(n => { Math.random = () => n }, luck)
    }
    await begin(); await move(p, 'f3e5'); await says(p, 'Is it safe')
    ok('a losing move is asked about, and nothing gives it away', !/[?][?]|lose a|Blunder|Mistake/i.test((await said()).replace('you would lose', '') + await p.innerText('#moves')) && await p.isHidden('#retract') && await p.isVisible('#safe') && !await p.locator('#arrows *').count())
    if (process.env.SHOT) await p.screenshot({path: process.env.SHOT})
    await p.reload(); await says(p, 'Is it safe')
    ok('it still asks after a reload', await p.isVisible('#safe'))
    await p.click('[data-s=d8]')
    ok('the computer\'s pieces are no answer', /Is it safe/.test(await said()))
    await p.click('[data-s=e5]'); await says(p, 'You saw it')
    if (process.env.SHOT) await p.screenshot({path: process.env.SHOT.replace('.png', '2.png')})
    ok('noticing it counts', (await score()).n === 1 && (await score()).saw === 1 && /knight/.test(await said()) && await p.isVisible('#retract') && await p.isHidden('#safe'))
    await p.click('#retract'); await says(p, 'Your move again')
    ok('and taking the move back leaves nothing to practise', !await saved() && await has(p, 'f3'))
    await move(p, 'f3e5'); await says(p, 'Is it safe'); await p.click('[data-s=e5]'); await says(p, 'You saw it'); await p.click('#keep'); await says(p, 'Black played')
    ok('playing on after all does', await saved() === 1)
    await begin(); await move(p, 'f3e5'); await says(p, 'Is it safe'); await p.click('#safe'); await says(p, 'Not safe')
    ok('missing it counts too', (await score()).n === 3 && (await score()).saw === 2)
    await begin(); await move(p, 'f3e5'); await says(p, 'Is it safe'); await p.click('[data-s=a1]'); await says(p, 'another piece')
    const open_board = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4'
    await begin({fens: [open_board]}, .1); await move(p, 'f1b5'); await says(p, 'Is it safe'); await p.focus('#safe'); await p.keyboard.press('Enter'); await says(p, 'Right, it\'s safe'); await says(p, 'Black played')
    ok('a safe move is asked about now and then, and the game goes on', (await score()).calm === 1 && (await score()).right === 1)
    await begin({fens: [open_board]}, .1); await move(p, 'f1b5'); await says(p, 'Is it safe'); await p.click('[data-s=b5]'); await says(p, 'It was safe'); await says(p, 'Black played')
    await begin({fens: [open_board]}); await move(p, 'f1b5'); await says(p, 'Black played')
    ok('but not always', (await score()).calm === 2)
    await begin({check: false}); await move(p, 'f3e5'); await says(p, 'take your move back')
    ok('without it, the coach speaks up as before', (await score()).n === 4)
    await p.click('#to-stats')
    ok('the progress page has the score', /noticed 2 of the 4 times.*danger in 1 of 2 safe/.test(await p.innerText('#guard-says')))
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
  async studied() {
    const p = await open(), fen = '5knr/pp1QnNpp/8/q2p4/B4P2/1p2P3/1r4PP/R2K3R w - - 0 1'
    await p.evaluate(fen => localStorage.setItem('chess-coach-mistakes', JSON.stringify([{id: fen.split(' ').slice(0, 4).join(' '), fen, best: 'd7e8', san: 'Qd8+', rating: 'blunder', box: 0, due: 1}])), fen)
    await p.reload(); await p.click('#to-puzzles'); await p.selectOption('#theme', 'mine'); await says(p, 'better move')
    await p.waitForTimeout(1500)   // it studies the position meanwhile
    await move(p, 'd7d8'); await says(p, 'Not Qd8')
    ok('a missed checkmate in one is explained after a long think', /checkmate in one/.test(await p.innerText('#coach')))
    await p.waitForTimeout(1000); await move(p, 'd7e8'); await says(p, 'Checkmate|Solved|Well|Right')
    ok('and the checkmate is accepted', !/stopped working/.test(await p.innerText('#coach')))
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
  async puzzles() {
    const p = await open()
    await move(p, 'e2e4'); await says(p, 'Black played')
    await p.click('#to-puzzles'); await says(p, 'your move')
    const all = await p.evaluate(() => PUZZLES)
    for (const theme of ['mate1', 'mate2', 'mate3', 'win']) {
      const z = all.find(z => z.theme === theme)
      await p.selectOption('#theme', theme)
      await p.waitForFunction(id => document.querySelector('#dots [aria-current]')?.dataset.id === id && /your move/.test(document.getElementById('say').innerText), z.id)
      if (theme === 'mate1') {
        const wrong = await p.evaluate(right => {
          for (const from of [...document.querySelectorAll('.sq.mv')].map(b => b.dataset.s)) {
            document.querySelector(`[data-s=${from}]`).click()
            const to = [...document.querySelectorAll('.sq.go')].map(b => b.dataset.s).find(s => from + s !== right && !/[18]$/.test(s))
            document.querySelector('.sq.sel')?.click()
            if (to) return from + to
          }
        }, z.line[0].slice(0, 4))
        await move(p, wrong); await says(p, 'Your move is back')
        ok('a wrong answer is put back', await p.locator('.sq.last').count() === 0)
      }
      for (let i = 0; i < z.line.length; i += 2) { await move(p, z.line[i]); await says(p, i + 1 < z.line.length ? 'What now' : 'Solved') }
      ok(`${theme}: solving it counts`, /^1 of/.test(await p.innerText('#tally')))
    }
    await p.click('#next'); await says(p, 'your move'); await p.click('#solve'); await says(p, 'doesn\'t count')
    ok('seeing the answer does not count', /^1 of/.test(await p.innerText('#tally')))
    await p.reload(); await says(p, 'your move')
    ok('solved puzzles survive a reload', /^1 of/.test(await p.innerText('#tally')))
    await p.click('#to-play'); await says(p, 'Carry on')
    ok('the game is still there afterwards', /e4/.test(await p.innerText('#moves')))
    ok(`no errors ${p.errors}`, !p.errors.length)
  },
}
const only = process.argv[2] || ''
await Promise.all(Object.entries(parts).filter(([name]) => name.includes(only)).map(([name, run]) =>
  run().catch(e => ok(`${name}: ${String(e.message).slice(0, 300)}`, false))))
await browser.close()
