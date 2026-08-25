import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import RequireBirthdate from './components/RequireBirthdate'
import LoginForm from './components/LoginForm'
import SignupForm from './components/SignupForm'
import BirthdateOnboarding from './components/BirthdateOnboarding'
import TimelinePage from './pages/TimelinePage'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="/signup" element={<SignupForm />} />
          <Route
            path="/welcome"
            element={
              <ProtectedRoute>
                <BirthdateOnboarding />
              </ProtectedRoute>
            }
          />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <RequireBirthdate>
                  <TimelinePage />
                </RequireBirthdate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/u/:username"
            element={
              <ProtectedRoute>
                <RequireBirthdate>
                  <TimelinePage />
                </RequireBirthdate>
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
