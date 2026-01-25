import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const repoRoot = resolve(new URL('.', import.meta.url).pathname, '../../..')
const distAssetsDir = resolve(repoRoot, 'services/audit-core/web/dist/assets')
const orderPagePath = resolve(repoRoot, 'services/audit-core/web/src/ui/pages/OrderPage.tsx')

function assert(condition, message) {
  if (!condition) {
    console.error(message)
    process.exit(1)
  }
}

const assets = readdirSync(distAssetsDir).filter((file) => file.endsWith('.js'))
assert(assets.length > 0, 'No build assets found in dist/assets')

for (const asset of assets) {
  const content = readFileSync(resolve(distAssetsDir, asset), 'utf8')
  assert(!content.includes('AssessmentDisabledPage is not defined'), `Found ReferenceError string in ${asset}`)
  assert(!/\bAssessmentDisabledPage\b/.test(content), `Found AssessmentDisabledPage token in ${asset}`)
  assert(!content.includes('nav is not defined'), `Found ReferenceError string in ${asset}`)
  assert(!/(?:^|[^.\w$])nav\(/.test(content), `Found possible nav() callsite in ${asset}`)
}

const orderSource = readFileSync(orderPagePath, 'utf8')
assert(orderSource.includes('useNavigate'), 'OrderPage should use useNavigate() for Review navigation')
assert(orderSource.includes('navigate('), 'OrderPage should navigate to assessment via navigate()')
assert(!orderSource.match(/<a[^>]*\shref=/i), 'OrderPage should not render Review using <a href="...">')
assert(!orderSource.includes('location.href'), 'OrderPage should not use location.href for Review navigation')
assert(!orderSource.match(/<button[^>]*type="submit"/i), 'OrderPage should not render submit buttons')

console.log('verify_assessment_build: OK')
