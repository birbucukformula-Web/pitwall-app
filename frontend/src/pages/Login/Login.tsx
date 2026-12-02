import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";

import {
  CheckCircle2,
  Eye,
  EyeOff,
  FolderKanban,
  LockKeyhole,
  Mail,
  SquareCheckBig,
  Users,
  X,
} from "lucide-react";

import { authApi } from "../../api/auth";
import formulaLogo from "../../assets/formula-logo.png";

import "./Login.css";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] =
    useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [rememberMe, setRememberMe] =
    useState(false);

  const { login } = useAuth();
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSuccessMessage, setResetSuccessMessage] = useState("");
  const [resetError, setResetError] = useState("");
  const [isResetLoading, setIsResetLoading] = useState(false);

  function openForgotModal() {
    setResetEmail(email.includes("@") ? email.trim() : "");
    setResetSuccessMessage("");
    setResetError("");
    setIsForgotModalOpen(true);
  }

  async function handleForgotSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    const trimmed = resetEmail.trim();
    if (!trimmed) {
      setResetError("Lütfen e-posta adresinizi girin.");
      return;
    }

    setResetError("");
    setResetSuccessMessage("");
    setIsResetLoading(true);
    try {
      const response = await authApi.requestPasswordReset(trimmed);
      setResetSuccessMessage(response.detail);
    } catch (err: unknown) {
      setResetError(
        err instanceof Error
          ? err.message
          : "Şifre sıfırlama e-postası gönderilemedi.",
      );
    } finally {
      setIsResetLoading(false);
    }
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!email.trim() || !password.trim()) {
      return;
    }

    setError("");
    setIsLoading(true);

    try {
      await login({ username: email, password });
      
      const from = location.state?.from?.pathname || "/dashboard";
      navigate(from, { replace: true });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Giriş yapılamadı. Lütfen bilgilerinizi kontrol edin.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="login-page">
      {/* LEFT SIDE */}

      <section className="login-showcase">
        <div className="login-background-shape login-shape-one" />
        <div className="login-background-shape login-shape-two" />
        <div className="login-dot-pattern" />

        {/* LOGO */}

        <div className="login-brand">
          <img
            src={formulaLogo}
            alt="1.5 Adana Formula Student"
          />

          <div>
            <strong>1.5 ADANA</strong>
            <span>FORMULA STUDENT</span>
          </div>
        </div>

        {/* CONTENT */}

        <div className="login-showcase-content">
          <span className="pitwall-label">
            PITWALL
          </span>

          <div className="pitwall-line" />

          <h1>
            Takımın işlerini
            <br />
            tek yerden{" "}
            <span>yönet.</span>
          </h1>

          <p>
            Görevlerini takip et, projelerine
            eriş ve takımınla koordineli çalış.
          </p>

          <div className="login-features">
            
            <div className="login-feature">
              <SquareCheckBig size={25} />

              <span>
                Görevlerini
                <br />
                takip et
              </span>
            </div>

            <div className="login-feature">
              <FolderKanban size={25} />

              <span>
                Projelerine
                <br />
                eriş
              </span>
            </div>

            <div className="login-feature">
              <Users size={25} />

              <span>
                Takımınla
                <br />
                koordineli çalış
              </span>
            </div>
          </div>
        </div>

        <div className="login-showcase-footer">
          © 2026 1.5 Adana Formula Student.
          Tüm hakları saklıdır.
        </div>
      </section>

      {/* RIGHT SIDE */}

      <section className="login-form-side">
        <div className="login-form-card">
          <div className="login-form-header">
            <h2>Hoş geldin!</h2>

            <p>
              Hesabınla giriş yaparak devam et.
            </p>
          </div>

          <form
            className="login-form"
            onSubmit={handleSubmit}
          >
            {/* EMAIL */}

            <label className="login-field">
              <span>E-posta veya Kullanıcı Adı</span>

              <div className="login-input">
                <Mail size={19} />

                <input
                  type="text"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder="E-posta veya kullanıcı adınızı girin"
                />
              </div>
            </label>

            {/* PASSWORD */}

            <label className="login-field">
              <span>Şifre</span>

              <div className="login-input">
                <LockKeyhole size={19} />

                <input
                  type={
                    showPassword
                      ? "text"
                      : "password"
                  }
                  value={password}
                  onChange={(event) =>
                    setPassword(
                      event.target.value,
                    )
                  }
                  placeholder="Şifreni gir"
                />

                <button
                  type="button"
                  className="password-button"
                  onClick={() =>
                    setShowPassword(
                      (previous) =>
                        !previous,
                    )
                  }
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>
            </label>

            {/* OPTIONS */}

            <div className="login-options">
              <label className="remember-option">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) =>
                    setRememberMe(
                      event.target.checked,
                    )
                  }
                />

                <span>Beni hatırla</span>
              </label>

              <button
                type="button"
                className="forgot-password"
                onClick={openForgotModal}
              >
                Şifremi unuttum?
              </button>
            </div>

            {error && (
              <div className="login-error" style={{ color: '#ff4d4f', fontSize: '14px', marginBottom: '16px', padding: '8px', backgroundColor: 'rgba(255,77,79,0.1)', borderRadius: '6px' }}>
                {error}
              </div>
            )}

            {/* LOGIN */}

            <button
              type="submit"
              className="login-submit"
              disabled={
                !email.trim() ||
                !password.trim() ||
                isLoading
              }
            >
              {isLoading ? "GİRİŞ YAPILIYOR..." : "GİRİŞ YAP"}
            </button>
          </form>

          <div className="login-contact">
            Hesabın yok mu?

            <button type="button" onClick={() => navigate("/register")}>
              Kayıt ol.
            </button>
          </div>
        </div>
      </section>

      {isForgotModalOpen && (
        <div
          className="forgot-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-password-title"
        >
          <div className="forgot-modal-card">
            <div className="forgot-modal-header">
              <div>
                <h3 id="forgot-password-title">Şifremi Unuttum</h3>
                <p>
                  Kayıtlı e-posta adresini yaz; sana tek kullanımlık şifre sıfırlama bağlantısı gönderelim.
                </p>
              </div>
              <button
                type="button"
                className="forgot-modal-close"
                onClick={() => setIsForgotModalOpen(false)}
                aria-label="Kapat"
              >
                <X size={18} />
              </button>
            </div>

            {resetSuccessMessage ? (
              <div className="reset-status-box">
                <div className="forgot-feedback forgot-feedback--success reset-success-banner">
                  <CheckCircle2 size={18} />
                  <span>{resetSuccessMessage}</span>
                </div>
                <p className="forgot-spam-note">
                  E-posta gelen kutunda görünmezse Spam / Gereksiz klasörünü kontrol etmeyi unutma.
                </p>
                <button
                  type="button"
                  className="login-submit reset-full-btn"
                  onClick={() => setIsForgotModalOpen(false)}
                >
                  TAMAM
                </button>
              </div>
            ) : (
              <form className="login-form" onSubmit={handleForgotSubmit}>
                <label className="login-field">
                  <span>E-posta Adresi</span>
                  <div className="login-input">
                    <Mail size={19} />
                    <input
                      type="email"
                      value={resetEmail}
                      onChange={(event) => setResetEmail(event.target.value)}
                      placeholder="ornek@pitwall.app"
                      autoFocus
                    />
                  </div>
                </label>

                {resetError && (
                  <div className="forgot-feedback forgot-feedback--error">
                    {resetError}
                  </div>
                )}

                <div className="forgot-modal-actions">
                  <button
                    type="button"
                    className="forgot-cancel-btn"
                    onClick={() => setIsForgotModalOpen(false)}
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    className="login-submit forgot-submit-btn"
                    disabled={isResetLoading || !resetEmail.trim()}
                  >
                    {isResetLoading ? "GÖNDERİLİYOR..." : "SIFIRLAMA BAĞLANTISI GÖNDER"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}