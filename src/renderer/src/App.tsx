import { HashRouter, Link, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "@/auth";
import { Loading } from "@/components/Loading";
import HomePage from "@/pages/HomePage";
import LearnRoute from "@/pages/LearnRoute";
import LoginPage from "@/pages/LoginPage";
import ProfilePage from "@/pages/ProfilePage";
import BadgesPage from "@/pages/learner/BadgesPage";
import CoursesPage from "@/pages/learner/CoursesPage";
import ProgressPage from "@/pages/learner/ProgressPage";
import TeachersPage from "@/pages/learner/TeachersPage";
import SearchPage from "@/pages/SearchPage";
import { Header } from "@/shell/Header";
import { StreakBar } from "@/shell/StreakBar";
import "@/shell/shell.css";

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <Routes>
          <Route path="login" element={<LoginPage />} />
          <Route element={<ProtectedLayout />}>
            <Route index element={<HomePage />} />
            {/* Placeholders for pages another agent will build. They render Home until then. */}
            <Route path="courses" element={<CoursesPage />} />
            <Route path="progress" element={<ProgressPage />} />
            <Route path="teachers" element={<TeachersPage />} />
            <Route path="badges" element={<BadgesPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="search" element={<SearchPage />} />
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
      <Header />
      <StreakBar />
      {guest && (
        <div className="guest-banner" role="status">
          You&apos;re browsing as a guest. <Link to="/login">Sign in</Link> to track your progress and points.
        </div>
      )}
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
