import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import './index.css'
import { AppProvider, useApp } from './state'
import { Layout } from './components/Layout'
import { SignIn } from './screens/SignIn'
import { Home } from './screens/Home'
import { Register } from './screens/Register'
import { Scan } from './screens/Scan'
import { DocumentPage } from './screens/Document'
import { Web } from './screens/Web'
import { Dashboard } from './screens/Dashboard'
import { SettingsPage } from './screens/Settings'

const qc = new QueryClient()

function Shell() {
  const { me, state } = useApp()
  // HashRouter keeps cover-sheet links like /#/d/MCC-000109 working on static hosting.
  if (!me || !state) return <SignIn />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="register" element={<Register />} />
        <Route path="scan" element={<Scan />} />
        <Route path="d/:tid" element={<DocumentPage />} />
        <Route path="web" element={<Web />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <AppProvider>
        <HashRouter>
          <Shell />
        </HashRouter>
        <Toaster position="top-center" richColors closeButton />
      </AppProvider>
    </QueryClientProvider>
  </StrictMode>,
)
