const path = require('path')
const { chromium } = require('playwright')

const root = path.resolve(__dirname, '..')
const html = path.join(root, 'docs', 'Hyra-Carbone-Guide-Espace-Entreprise.html')
const pdf = path.join(root, '..', 'Hyra Carbone - Guide de l\'espace entreprise.pdf')

;(async () => {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } })
  await page.goto('file:///' + html.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 120000 })
  await page.waitForTimeout(1500)
  await page.emulateMedia({ media: 'print' })
  await page.pdf({
    path: pdf,
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: '0', right: '0', bottom: '0', left: '0' },
  })
  console.log('PDF:', pdf)
  await browser.close()
})().catch(error => {
  console.error(error)
  process.exit(1)
})
