import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const repoRoot = resolve(new URL('.', import.meta.url).pathname, '../../..')
const routerPath = resolve(repoRoot, 'services/audit-core/web/src/router.tsx')
const orderPagePath = resolve(repoRoot, 'services/audit-core/web/src/ui/pages/OrderPage.tsx')

function assert(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

execSync('npm run build', { cwd: repoRoot, stdio: 'inherit' })

const routerSource = readFileSync(routerPath, 'utf8')
const hasAssessmentUsage = routerSource.includes('AssessmentDisabledPage')
const hasAssessmentImport = routerSource.includes("from './ui/pages/review-new/AssessmentDisabledPage'")
assert(!hasAssessmentUsage || hasAssessmentImport, 'router.tsx references AssessmentDisabledPage without import')

const orderSource = readFileSync(orderPagePath, 'utf8')
const hasReviewHref = orderSource.includes('href="/app/review/tasks/')
assert(!hasReviewHref, 'OrderPage should not render Review using <a href="...">')
assert(
  orderSource.includes('nav(`/app/review/tasks/${t.id}/assessment`)'),
  'OrderPage should navigate to assessment via useNavigate()'
)

console.log('verify_review_entrypoints: OK')
