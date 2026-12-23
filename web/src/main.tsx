import { StrictMode, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import './index.css'
import { Shell } from './ui'
import { titleFor } from './title'
import Overview from './pages/Overview'
import ServicePage from './pages/ServicePage'
import DayPage from './pages/DayPage'
import { IncidentList, IncidentDetail } from './pages/Incidents'

function Title() {
  const { pathname } = useLocation()
  useLayoutEffect(() => { document.title = titleFor(pathname); window.scrollTo(0, 0) }, [pathname])
  return null
}

const NotFound = () => (
  <div className="py-24 text-center text-sm">
    <p className="text-muted">ページが見つかりません</p>
    <Link to="/" className="mt-3 inline-block text-accent underline">一覧へ</Link>
  </div>
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Title />
        <Shell>
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/s/:id" element={<ServicePage />} />
            <Route path="/s/:id/d/:date" element={<DayPage />} />
            <Route path="/s/:id/:sub" element={<ServicePage />} />
            <Route path="/incidents" element={<IncidentList />} />
            <Route path="/incidents/:id" element={<IncidentDetail />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Shell>
      </BrowserRouter>
    </MotionConfig>
  </StrictMode>,
)
