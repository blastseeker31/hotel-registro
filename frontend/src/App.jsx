import { Routes, Route, Link, useLocation } from 'react-router-dom';
import CaptureForm from './components/CaptureForm';
import AdminPanel from './components/AdminPanel';
import Dashboard from './components/Dashboard';

export default function App() {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      {/* Nav */}
      <nav className="bg-dark shadow-sm sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <img src="/logo.png" alt="Hotel Principe" className="h-10 w-auto" />
          </Link>
          <div className="flex gap-1">
            <Link to="/"
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
                ${location.pathname === '/' ? 'bg-gold text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
              Captura
            </Link>
            <Link to="/dashboard"
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
                ${location.pathname === '/dashboard' ? 'bg-gold text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
              Dashboard
            </Link>
            <Link to="/admin"
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
                ${location.pathname === '/admin' ? 'bg-gold text-white shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
              Administracion
            </Link>
          </div>
        </div>
      </nav>

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<CaptureForm />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/admin" element={<AdminPanel />} />
        </Routes>
      </main>

      <footer className="py-3 text-center text-[11px] text-dark/30">
        Hotel Principe &copy; {new Date().getFullYear()}
      </footer>
    </div>
  );
}
