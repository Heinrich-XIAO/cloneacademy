import { HashRouter, Link, Navigate, NavLink, Outlet, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "@/auth";
import { Loading } from "@/components/Loading";
import LoginPage from "@/pages/LoginPage";
import HomePage from "@/pages/HomePage";
import ProfilePage from "@/pages/ProfilePage";
import LearnRoute from "@/pages/LearnRoute";
import { UpdatePill } from "@/update/UpdatePill";

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <Routes>
          <Route path="login" element={<LoginPage />} />
          <Route element={<ProtectedLayout />}>
            <Route index element={<HomePage />} />
            {/* Same page as Home; the nav entry exists so the sidebar can highlight it. */}
            <Route path="courses" element={<HomePage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="learn/*" element={<LearnRoute />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </HashRouter>
  );
}

function ProtectedLayout() {
  const { user, guest, loading } = useAuth();
  if (loading) {
    return (
      <div className="boot">
        <Loading label="Opening CloneAcademy…" />
      </div>
    );
  }
  if (!user && !guest) return <Navigate to="/login" replace />;

  return (
    <div className="app">
      <Sidebar />
      <main className="main">
        {guest && (
          <div className="guest-banner" role="status">
            You're browsing as a guest. <Link to="/login">Sign in</Link> to track your progress and points.
          </div>
        )}
        <div className="page">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function Sidebar() {
  const { user, streak, signOut } = useAuth();
  return (
    <aside className="sidebar">
      <Link to="/" className="brand">
        <span className="brand-mark" aria-hidden>
          C
        </span>
        CloneAcademy
      </Link>

      <nav className="nav" aria-label="Main">
        <NavLink to="/" end className="nav-link">
          Home
        </NavLink>
        <NavLink to="/courses" className="nav-link">
          My courses
        </NavLink>
        <NavLink to="/profile" className="nav-link">
          Profile
        </NavLink>
      </nav>

      <div className="sidebar-footer">
        <UpdatePill />
        {user ? (
          <>
            <Link to="/profile" className="account">
              <span className="account-name">{user.nickname}</span>
              <span className="account-stats">
                {user.points.toLocaleString()} points · <span title="Daily streak">🔥 {streak?.length ?? 0}</span>
              </span>
            </Link>
            <button className="btn btn-ghost btn-block" type="button" onClick={() => void signOut()}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <p className="muted small">Browsing as guest</p>
            <Link className="btn btn-primary btn-block" to="/login">
              Sign in
            </Link>
          </>
        )}
      </div>
    </aside>
  );
}
