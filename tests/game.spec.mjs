import { test, expect } from '@playwright/test'

async function center(locator) {
  const { x, y, width, height } = await locator.boundingBox()
  return { x: x + width / 2, y: y + height / 2 }
}

for (const touch of [false, true]) {
  test.describe(touch ? 'mobile touch' : 'desktop mouse', () => {
    test.use({ hasTouch: touch, isMobile: touch, viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 900 } })
    test('completes all twelve checks and verifies session totals', async ({ page, context }) => {
      const errors = []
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
      const stage = (index) => expect(page.locator('#check-number')).toHaveText('CHECK ' + String(index).padStart(2, '0') + ' / 12')
      const status = page.locator('#feedback')

      await page.goto('/')
      await stage(1)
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
      await tap(button('Submit selection'))
      await expect(status).toContainText('Selection rejected')
      await expect(page.locator('#attempts')).toHaveText('Attempts 1')
      for (const tile of [1, 5, 8]) await tap(button('Tile ' + tile))
      await tap(button('Submit selection'))

      await stage(4)
      await tap(button('Press and hold'))
      await expect(status).toContainText('Recorded')
      await down(await center(button('Press and hold')))
      await expect(page.locator('.hold-track')).toBeHidden()
      await page.waitForTimeout(1760)
      await up()

      await stage(5)
      const bed = await center(page.locator('.slider-bed'))
      await down(await center(page.getByRole('slider')))
      await move(bed)
      await expect(page.locator('.slider-module output')).toHaveText('50%', { timeout: 3000 })
      await page.waitForTimeout(250)
      await up()

      await stage(6)
      const field = await page.locator('.pixel-field').boundingBox()
      if (touch) await page.touchscreen.tap(field.x + 10, field.y + 10)
      else await page.mouse.click(field.x + 10, field.y + 10)
      await expect(status).toContainText('No defect detected')
      await tap(button('Defective pixel'))

      await stage(7)
      const positions = await page.locator('.trace-guide').evaluate((path) => {
        const matrix = path.getScreenCTM()
        return Array.from({ length: 85 }, (_, index) => {
          const { x, y } = path.getPointAtLength(path.getTotalLength() * index / 84)
          const screen = new DOMPoint(x, y).matrixTransform(matrix)
          return { x: screen.x, y: screen.y }
        })
      })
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
      await expect(page.getByRole('heading', { name: 'Humanity verified' })).toBeVisible({ timeout: 5500 })
      await expect(page.locator('#completed')).toHaveText('12 / 12')
      await expect(page.locator('#failures')).toHaveText('5')
      const finalElapsed = await page.locator('#elapsed').textContent()
      await page.waitForTimeout(1050)
      await expect(page.locator('#elapsed')).toHaveText(finalElapsed)
      expect(errors).toEqual([])
      await tap(button('Start a new session'))
      await stage(1)
      await expect(page.locator('#failures')).toHaveText('0')
    })
  })
}
