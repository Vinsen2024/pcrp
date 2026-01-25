import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AppRouter } from './router'
import { AppErrorBoundaryWithLocation } from './ui/components/AppErrorBoundary'
import './style.css'

const buildTag =
  import.meta.env.VITE_BUILD_SHA ||
  import.meta.env.VITE_BUILD_VERSION ||
  import.meta.env.MODE ||
  'unknown'

console.warn('[BUILD_TAG]', buildTag)

const meta = document.querySelector('meta[name="build-sha"]')
if (meta) {
  meta.setAttribute('content', buildTag)
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppErrorBoundaryWithLocation>
        <AppRouter />
      </AppErrorBoundaryWithLocation>
    </BrowserRouter>
  </React.StrictMode>,
)
