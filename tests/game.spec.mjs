import { test, expect } from '@playwright/test'

async function center(locator) {
  const { x, y, width, height } = await locator.boundingBox()
  return { x: x + width / 2, y: y + height / 2 }
}

for (const touch of [false, true]) {
  test.describe(touch ? 'mobile touch' : 'desktop mouse', () => {
    test.use({ hasTouch: touch, isMobile: touch, viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 } })
    test('completes all twelve checks and verifies session totals', async ({ page, context }, testInfo) => {
      const errors = []
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      await page.addInitScript(() => {
        window.feedbackEvents = { tones: 0, vibrations: [] }
        const oscillator = AudioContext.prototype.createOscillator
        AudioContext.prototype.createOscillator = function () {
          window.feedbackEvents.tones++
          return oscillator.call(this)
        }
        Object.defineProperty(navigator, 'vibrate', {
          value: (duration) => { window.feedbackEvents.vibrations.push(duration); return true },
        })
      })
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })

      const client = touch ? await context.newCDPSession(page) : null
      const point = (type, position) => client.send('Input.dispatchTouchEvent', {
        type, touchPoints: position ? [{ ...position, id: 1 }] : [],
      })
      const tap = (locator) => touch ? locator.tap() : locator.click()
      const down = async (position) => {
        if (touch) await point('touchStart', position)
        else {
          await page.mouse.move(position.x, position.y)
          await page.mouse.down()
        }
      }
      const move = (position) => touch ? point('touchMove', position) : page.mouse.move(position.x, position.y)
      const up = () => touch ? point('touchEnd') : page.mouse.up()
      const button = (name) => page.getByRole('button', { name, exact: true })
      async function fitViewport() {
        const layout = await page.evaluate(() => {
          const width = document.documentElement.clientWidth
          const clipping = [...document.querySelectorAll('button')].filter((button) => {
            const bounds = button.getBoundingClientRect()
            return bounds.width > 0 && (bounds.x < -1 || bounds.right > width + 1)
          }).map((button) => button.textContent.trim())
          return { fits: document.documentElement.scrollWidth <= width, clipping }
        })
        expect(layout).toEqual({ fits: true, clipping: [] })
        expect(await page.locator('body').innerText()).not.toMatch(/[\p{Extended_Pictographic}\uFE0F\u20E3\u2013\u2014;]/u)
      }
      async function capture(name) {
        if (process.env.PLAYWRIGHT_SCREENSHOTS) {
          await page.screenshot({ path: testInfo.outputPath(name + '.png'), animations: 'disabled', fullPage: true })
        }
      }
      const stage = async (index) => {
        await expect(page.locator('#check-number')).toHaveText('CHECKPOINT ' + String(index).padStart(2, '0') + ' / 12')
        await page.locator('#card-body').evaluate((body) => Promise.allSettled(body.getAnimations().map((animation) => animation.finished)))
        await fitViewport()
        const lines = await page.locator('#instruction').evaluate((subtitle) => {
          const range = document.createRange()
          range.selectNodeContents(subtitle)
          return range.getClientRects().length
        })
        expect(lines).toBe(1)
      }
      const status = page.locator('#feedback')

      await page.goto('/')
      await stage(1)
      const fonts = await page.evaluate(async () => {
        const specs = [400, 500, 600].map((weight) => weight + ' 16px "IBM Plex Sans"')
          .concat([400, 500].map((weight) => weight + ' 11px "IBM Plex Mono"'))
        return Promise.all(specs.map(async (spec) => (await document.fonts.load(spec)).length > 0))
      })
      expect(fonts).toEqual([true, true, true, true, true])
      await expect(page.locator('#elapsed')).toHaveText(/^\d{2}:\d{2}\.\d$/)
      await capture('01-standard')
      await expect(button('Stage Select / Practice')).toBeHidden()
      await expect(button('Sound: off')).toHaveAttribute('aria-pressed', 'false')
      expect(await page.evaluate(() => window.feedbackEvents.tones)).toBe(0)
      await tap(button('Sound: off'))
      await expect(button('Sound: on')).toHaveAttribute('aria-pressed', 'true')
      await expect.poll(() => page.evaluate(() => window.feedbackEvents.tones)).toBeGreaterThan(0)
      await tap(button('I am not a robot'))
      await stage(2)
      for (let index = 0; index < 4; index++) {
        const target = await center(button('I am not a robot'))
        if (touch) {
          await page.touchscreen.tap(target.x, target.y)
        } else {
          await page.mouse.move(1, 1)
          await move(target)
        }
        await page.waitForTimeout(290)
        expect(await center(button('I am not a robot'))).not.toEqual(target)
      }
      await tap(button('I am not a robot'))

      await stage(3)
      await capture('03-grid')
      await tap(button('Submit selection'))
      await expect(status).toContainText('Selection rejected')
      await tap(button('Submit selection'))
      await tap(button('Submit selection'))
      await expect(page.locator('#attempts')).toHaveText('Attempts 3')
      for (const tile of [1, 5, 8]) await tap(button('Tile ' + tile))
      await tap(button('Submit selection'))

      await stage(4)
      await tap(button('Press and hold'))
      await expect(status).toHaveText(/^Released at \d\.\d{2}s\. Humans can count to three\.$/)
      await capture('04-hold-feedback')
      await down(await center(button('Press and hold')))
      const heldAt = performance.now()
      await expect(page.locator('.hold-track')).toBeHidden()
      await page.waitForTimeout(Math.max(0, 3000 - (performance.now() - heldAt)))
      await up()

      await stage(5)
      await expect(page.locator('.slider-bed')).toHaveCSS('touch-action', 'none')
      const bed = await center(page.locator('.slider-bed'))
      await down(await center(page.getByRole('slider')))
      await move(bed)
      await expect(page.locator('.slider-module output')).toHaveText('50%', { timeout: 3000 })
      await page.waitForTimeout(250)
      await up()

      await stage(6)
      await expect(page.locator('.pixel-hit')).toHaveCSS('padding', '12px')
      await expect(page.locator('.pixel-hit i')).toHaveCSS('width', '4px')
      await capture('06-defective-pixel')
      const field = await page.locator('.pixel-field').boundingBox()
      if (touch) await page.touchscreen.tap(field.x + 10, field.y + 10)
      else await page.mouse.click(field.x + 10, field.y + 10)
      await expect(status).toContainText('No defect detected')
      await tap(button('Defective pixel'))

      await stage(7)
      await expect(page.locator('.trace-field')).toHaveCSS('touch-action', 'none')
      const positions = await page.locator('.trace-guide').evaluate((path) => {
        const matrix = path.getScreenCTM()
        return Array.from({ length: 85 }, (_, index) => {
          const { x, y } = path.getPointAtLength(path.getTotalLength() * index / 84)
          const screen = new DOMPoint(x, y).matrixTransform(matrix)
          return { x: screen.x, y: screen.y }
        })
      })
      await down(positions[0])
      await page.waitForTimeout(100)
      await move({ x: positions[0].x, y: positions[0].y - 24 })
      await up()
      await expect(status).toContainText('Outside the corridor')
      await down(positions[0])
      for (const position of positions.slice(1)) {
        await move(position)
        await page.waitForTimeout(17)
      }
      await up()

      await stage(8)
      await tap(button('Show sequence'))
      await expect(page.locator('.sequence svg')).toHaveCount(4)
      const sequence = await page.locator('.sequence svg').evaluateAll((items) => items.map((item) => item.innerHTML))
      const keys = await page.locator('.symbol-controls button').evaluateAll((items) => items.map((item) => ({
        name: item.getAttribute('aria-label'), shape: item.querySelector('svg').innerHTML,
      })))
      for (const shape of sequence.reverse()) await tap(button(keys.find((key) => key.shape === shape).name))

      await stage(9)
      await expect(button('Security dial')).toHaveCSS('touch-action', 'none')
      const dial = await center(button('Security dial'))
      const orbit = (angle) => ({ x: dial.x + 43 * Math.cos(angle), y: dial.y + 43 * Math.sin(angle) })
      await down(orbit(0))
      for (let step = 1; step <= 36 && await button('Security dial').count(); step++) {
        await move(orbit(step * Math.PI / 18))
        if (await page.locator('.dial.engaged').count()) break
      }
      await up()

      await stage(10)
      await tap(button('Accept & Continue'))
      await expect(status).toHaveText("You didn't read line 14")
      await page.getByText("Click the word 'Human' in the title above to proceed.").scrollIntoViewIfNeeded()
      await expect(button('Human')).toHaveCSS('text-decoration-line', 'underline')
      await capture('10-fine-print')
      await tap(button('Human'))

      await stage(11)
      await tap(button('Play pattern'))
      const beat = button('Tap')
      await beat.waitFor()
      const beatCenter = await center(beat)
      const tapBeat = () => touch ? page.touchscreen.tap(beatCenter.x, beatCenter.y) : page.mouse.click(beatCenter.x, beatCenter.y)
      await tapBeat()
      await page.waitForTimeout(610)
      await tapBeat()
      await page.waitForTimeout(213)
      await tapBeat()

      await stage(12)
      await tap(button('Start countdown'))
      if (touch) await button('Skip').tap({ force: true })
      else await page.keyboard.press('x')
      await expect(status).toContainText('Input detected')
      await tap(button('Start countdown'))
      const certificate = page.getByRole('heading', { name: 'Verification Certificate' })
      await expect(certificate).toBeVisible({ timeout: 5500 })
      await expect(page.getByText('Verified Human', { exact: true })).toBeVisible()
      await expect(page.locator('#completed')).toHaveText('12 / 12')
      await expect(page.locator('#failures')).toHaveText('8')
      await expect(page.locator('.certificate-rank dd')).toHaveText(/^\d+\.\d% /)
      await expect(page.locator('.retry-grid li')).toHaveCount(12)
      await expect(page.locator('.retry-grid .repeated')).toHaveCount(1)
      await fitViewport()
      await capture('12-certificate')
      const certificateTime = await page.locator('.certificate dd').first().textContent()
      const clock = await page.locator('#elapsed').textContent()
      const [minutes, seconds] = clock.split(':').map(Number)
      expect((minutes * 60 + seconds).toFixed(1) + 's').toBe(certificateTime)
      await tap(button('Copy Result'))
      await expect(page.locator('.copy-status')).toHaveText('Result copied.')
      const share = await page.evaluate(() => navigator.clipboard.readText())
      expect(share.split(/\r?\n/)).toEqual([
        'Humanity Check · Verified Human',
        '●●○◐●◐◐●●◐●◐',
        certificateTime + ' · 8 fails',
        new URL('/', page.url()).href,
      ])
      const finalElapsed = await page.locator('#elapsed').textContent()
      await tap(button('Stage Select / Practice'))
      const drawer = page.getByRole('dialog')
      await expect(drawer).toBeVisible()
      await expect(drawer.getByRole('button')).toHaveCount(13)
      await fitViewport()
      await tap(drawer.getByRole('button', { name: /Fine Print Trap/ }))
      await expect(page.locator('#check-number')).toHaveText('PRACTICE 10 / 12')
      await tap(button('Accept & Continue'))
      await expect(page.locator('#attempts')).toHaveText('Practice attempts 1')
      await tap(button('Human'))
      await expect(page.getByRole('heading', { name: 'Practice check passed' })).toBeVisible()
      await tap(button('Practice again'))
      await expect(page.locator('#attempts')).toHaveText('Practice attempts 0')
      await tap(button('Exit practice'))
      await expect(certificate).toBeVisible()
      await expect(page.locator('#elapsed')).toHaveText(finalElapsed)
      await expect(page.locator('#failures')).toHaveText('8')

      const signals = await page.evaluate(() => window.feedbackEvents)
      expect(signals.tones).toBeGreaterThan(12)
      expect(signals.vibrations).toEqual(touch ? [15, 22, 22, 22] : [])
      await tap(button('Sound: on'))
      await expect(button('Sound: off')).toHaveAttribute('aria-pressed', 'false')
      await page.reload()
      await expect(certificate).toBeVisible()
      await expect(page.locator('.certificate dd').first()).toHaveText(certificateTime)
      await tap(button('Start a new session'))
      await stage(1)
      await expect(button('Stage Select / Practice')).toBeVisible()
      await expect(page.locator('#failures')).toHaveText('0')
      expect(errors).toEqual([])
    })
  })
}
