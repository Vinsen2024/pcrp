export function isDevLikeEnv() {
  if (typeof import.meta === 'undefined') return false
  const mode = String(import.meta.env?.MODE || '')
  return Boolean(import.meta.env?.DEV) || mode === 'development' || mode === 'test'
}

export function isAssessmentEnabled() {
  if (isDevLikeEnv()) return true
  const envEnabled =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_ENABLE_ASSESSMENT === '1'
  const storageEnabled =
    typeof window !== 'undefined' && window.localStorage.getItem('ENABLE_ASSESSMENT') === '1'
  return Boolean(envEnabled || storageEnabled)
}

export function notifyAssessmentDisabled() {
  if (typeof window === 'undefined') return
  const message =
    '风险评估功能未开启。请联系管理员或在本地开启 ENABLE_ASSESSMENT。'
  window.dispatchEvent(new CustomEvent('app:toast', { detail: { message, variant: 'info' } }))
  window.setTimeout(() => {
    window.alert(message)
  }, 0)
}
