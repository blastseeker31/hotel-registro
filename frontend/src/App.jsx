import { Routes, Route, Link, useLocation } from 'react-router-dom';
import CaptureForm from './components/CaptureForm';
import AdminPanel from './components/AdminPanel';
import Dashboard from './components/Dashboard';

export default function App() {
  const location = useLocation();

  return (
    <div className="h-dvh bg-cream flex flex-col overflow-hidden">
      {/* Nav */}
      <nav className="bg-dark shadow-sm z-40 flex-shrink-0">
        <div className="max-w-6xl mx-auto px-3 h-12 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src="/logo.png" alt="Hotel Principe" className="h-8 w-auto" />
          </Link>
          <div className="flex gap-0.5">
            <Link to="/"
              className={`px-3 py-1.5 text-xs font-medium transition-colors
                ${location.pathname === '/' ? 'bg-gold text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
              Captura
            </Link>
            <Link to="/dashboard"
              className={`px-3 py-1.5 text-xs font-medium transition-colors
                ${location.pathname === '/dashboard' ? 'bg-gold text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
              Dashboard
            </Link>
            <Link to="/admin"
              className={`px-3 py-1.5 text-xs font-medium transition-colors
                ${location.pathname === '/admin' ? 'bg-gold text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
              Admin
            </Link>
          </div>
        </div>
      </nav>

      <main className="flex-1 overflow-y-auto">
        <Routes>
          <Route path="/" element={<CaptureForm />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/admin" element={<AdminPanel />} />
        </Routes>
      </main>
    </div>
  );
}
