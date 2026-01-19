import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AppRouter } from './router'
import { AppErrorBoundaryWithLocation } from './ui/components/AppErrorBoundary'
import './style.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppErrorBoundaryWithLocation>
        <AppRouter />
      </AppErrorBoundaryWithLocation>
    </BrowserRouter>
  </React.StrictMode>,
)
