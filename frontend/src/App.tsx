import { BrowserRouter, HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { RequireAuth } from './components/RequireAuth';
import Login from './pages/Login';
import SignUp from './pages/SignUp';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import PriorAuthHelp from './pages/PriorAuthHelp';

const MOCK_MODE = import.meta.env.VITE_MOCK_MODE === 'true';
// GitHub Pages has no server-side routing, so a hard refresh or a shared
// link to a nested path (like /profile) would 404 under normal browser
// history mode. HashRouter keeps the whole route in the URL fragment
// (e.g. #/profile), which never round-trips to the server at all — only
// used for the static demo build, not for local dev against a real server.
const Router = MOCK_MODE ? HashRouter : BrowserRouter;

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Layout>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/help/prior-authorization" element={<PriorAuthHelp />} />
            <Route
              path="/dashboard"
              element={
                <RequireAuth>
                  <Dashboard />
                </RequireAuth>
              }
            />
            <Route
              path="/profile"
              element={
                <RequireAuth>
                  <Profile />
                </RequireAuth>
              }
            />
          </Routes>
        </Layout>
      </Router>
    </AuthProvider>
  );
}