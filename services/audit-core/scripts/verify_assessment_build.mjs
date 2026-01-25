import { execSync } from 'node:child_process'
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

execSync('npm run build', { cwd: repoRoot, stdio: 'inherit' })

const assets = readdirSync(distAssetsDir).filter((file) => file.endsWith('.js'))
assert(assets.length > 0, 'No build assets found in dist/assets')

for (const asset of assets) {
  const content = readFileSync(resolve(distAssetsDir, asset), 'utf8')
  assert(!content.includes('AssessmentDisabledPage is not defined'), `Found ReferenceError string in ${asset}`)
  assert(!/\bAssessmentDisabledPage\b/.test(content), `Found AssessmentDisabledPage token in ${asset}`)
}

const orderSource = readFileSync(orderPagePath, 'utf8')
assert(!orderSource.includes('href="/app/review/tasks/'), 'OrderPage should not render Review using <a href="...">')
assert(
  orderSource.includes('nav(`/app/review/tasks/${t.id}/assessment`)'),
  'OrderPage should navigate to assessment via useNavigate()'
)

console.log('verify_assessment_build: OK')
