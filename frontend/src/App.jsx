import Workspace from './Workspace';
import { Routes, Route } from "react-router-dom"
import FloatingShape from "./auth/FloatingShape.jsx"
import SignupPage from "./pages/SignupPage.jsx"
import LoginPage from "./pages/LoginPage.jsx"
import ForgotPassword from "./pages/forgotPassword.jsx"
import EmailVerificationPage from "./pages/EmailVerificationPage.jsx"
import ResetPassword from "./pages/ResetPasswordPage.jsx"

function App() {

  return (
    <Routes>
    <Route path="/" element={<Workspace />} />
    <Route path="/signup" element={<SignupPage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/forgotPassword" element={<ForgotPassword />} />
    <Route path="/verify-email" element={<EmailVerificationPage />} />
    <Route path="/reset-password/:token" element={<ResetPassword />} />
    </Routes>
  );
}

export default App