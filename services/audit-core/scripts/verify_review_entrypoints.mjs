import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const repoRoot = resolve(new URL('.', import.meta.url).pathname, '../../..')
const routerPath = resolve(repoRoot, 'services/audit-core/web/src/router.tsx')

function assert(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

execSync('npm run build', { cwd: repoRoot, stdio: 'inherit' })

const routerSource = readFileSync(routerPath, 'utf8')
assert(
  routerSource.includes('AssessmentRouteGuard'),
  'router.tsx should keep AssessmentRouteGuard for assessment routing'
)

const reviewTextCandidates = execSync('rg -l "Review" services/audit-core/web/src/ui/pages', { cwd: repoRoot })
  .toString()
  .trim()
  .split('\n')
  .filter(Boolean)

const reviewButtonCandidates = reviewTextCandidates.filter((candidate) => {
  const source = readFileSync(resolve(repoRoot, candidate), 'utf8')
  return /detailPathFor/.test(source) && /<button[^>]*>[\s\S]*?Review[\s\S]*?<\/button>/i.test(source)
})

assert(
  reviewButtonCandidates.length === 1,
  `Expected one Review button file, found ${reviewButtonCandidates.length}: ${reviewButtonCandidates.join(', ')}`
)

const reviewButtonPath = resolve(repoRoot, reviewButtonCandidates[0])
const reviewSource = readFileSync(reviewButtonPath, 'utf8')
assert(reviewSource.includes('useNavigate'), 'Review entrypoint should use useNavigate()')
assert(reviewSource.includes('navigate('), 'Review entrypoint should navigate via navigate()')
assert(!reviewSource.match(/<a[^>]*\shref=/i), 'Review entrypoint should not render <a href="...">')
assert(!reviewSource.includes('location.href'), 'Review entrypoint should not use location.href')
assert(!reviewSource.match(/<button[^>]*type="submit"/i), 'Review entrypoint should not render submit buttons')

console.log('verify_review_entrypoints: OK')
