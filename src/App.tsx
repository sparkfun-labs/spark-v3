import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import Landing from './pages/Landing'
import Discover from './pages/Discover'
import Token from './pages/Token'
import { AppShell } from './components/app/AppShell'
import { TrackShell } from './components/track/TrackShell'
import Wallet from './pages/track/Wallet'
import Setup from './pages/track/Setup'
import Project from './pages/track/Project'
import Report from './pages/track/Report'
import Alerts from './pages/track/Alerts'
import Settings from './pages/track/Settings'
import Admin from './pages/track/Admin'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    // Recent browsers return a Promise from scrollTo, which must not reach React as a cleanup
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])
  return null
}

/** app.justspark.fun/<wallet>: opens the setup screen and detects that wallet's coins */
function WalletLink() {
  const { wallet = '' } = useParams()
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet) ? <Navigate to={`/app/track?wallet=${wallet}`} replace /> : <Navigate to="/" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        {/* app.justspark.fun opens straight on the tracker; other hosts keep the landing page */}
        <Route path="/" element={location.hostname.startsWith('app.') ? <Navigate to="/app" replace /> : <Landing />} />
        <Route element={<AppShell />}>
          <Route path="/discover" element={<Discover />} />
          <Route path="/tokens/:slug" element={<Token />} />
        </Route>
        <Route path="/app" element={<TrackShell />}>
          <Route index element={<Wallet />} />
          <Route path="track" element={<Setup />} />
          <Route path="projects" element={<Navigate to="/app/track" replace />} />
          <Route path="p/:slug" element={<Project />} />
          <Route path="report" element={<Report />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="settings" element={<Settings />} />
          <Route path="admin" element={<Admin />} />
        </Route>
        <Route path="/:wallet" element={<WalletLink />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
