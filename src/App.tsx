import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AdminGuard } from './components/AdminGuard'
import { Footer } from './components/Footer'
import { Navbar } from './components/Navbar'
import { ToastProvider } from './components/ToastContext'
import { AdminDashboardPage } from './pages/AdminDashboardPage'
import { AdminExamQuestionsPage } from './pages/AdminExamQuestionsPage'
import { AdminExamResultsPage } from './pages/AdminExamResultsPage'
import { LeaderboardPage } from './pages/LeaderboardPage'
import { StudentHomePage } from './pages/StudentHomePage'
import { StudyExamPage } from './pages/StudyExamPage'
import { TakeExamPage } from './pages/TakeExamPage'

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
          <Navbar />
          <div className="flex-1">
            <Routes>
              {/* Student Routes */}
              <Route path="/" element={<StudentHomePage />} />
              <Route path="/exam/:examId" element={<TakeExamPage />} />
              <Route path="/study/:examId" element={<StudyExamPage />} />
              <Route path="/leaderboard/:examId" element={<LeaderboardPage />} />

              {/* Admin Routes */}
              <Route
                path="/admin"
                element={<AdminGuard>{(user) => <AdminDashboardPage user={user} />}</AdminGuard>}
              />
              <Route
                path="/admin/exams/:examId"
                element={<AdminGuard>{() => <AdminExamQuestionsPage />}</AdminGuard>}
              />
              <Route
                path="/admin/exams/:examId/results"
                element={<AdminGuard>{() => <AdminExamResultsPage />}</AdminGuard>}
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
          <Footer />
        </div>
      </BrowserRouter>
    </ToastProvider>
  )
}
