/** Inside another page the app is only a preview, and it has to say so before anything is saved. */
import { expect, test } from '@playwright/test'

test('inside another page the app says it’s a preview, and offers no export', async ({ page }) => {
  await page.route('**/host.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><iframe src="./" style="border:0;width:402px;height:874px"></iframe></body>' }),
  )
  await page.goto('host.html')
  const app = page.frameLocator('iframe')
  await expect(app.getByRole('heading', { name: 'A preview of Eighth Rank' })).toBeVisible()
  await expect(app.getByText('Don’t start your climb here.')).toBeVisible()
  await app.locator('button[data-main]').click()
  await expect(app.getByRole('textbox')).toBeVisible()
  await page.frames()[1].evaluate(() => void (location.hash = '#/about'))
  await expect(app.getByRole('heading', { name: 'Backup' })).toBeVisible()
  await expect(app.getByRole('button', { name: 'Export' })).toHaveCount(0)
  await expect(app.getByRole('button', { name: 'Put the app on this device' })).toHaveCount(0)
})
