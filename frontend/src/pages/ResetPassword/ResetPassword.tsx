import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FolderKanban,
  LockKeyhole,
  SquareCheckBig,
  Users,
} from "lucide-react";

import { authApi } from "../../api/auth";
import formulaLogo from "../../assets/formula-logo.png";
import "../Login/Login.css";

type LinkStatus = "checking" | "valid" | "invalid" | "success";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const uid = searchParams.get("uid") ?? "";
  const token = searchParams.get("token") ?? "";

  const [linkStatus, setLinkStatus] = useState<LinkStatus>(
    uid && token ? "checking" : "invalid",
  );
  const [statusMessage, setStatusMessage] = useState(
    uid && token ? "" : "Geçersiz veya eksik şifre sıfırlama bağlantısı.",
  );

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!uid || !token) {
      return;
    }

    let cancelled = false;
    authApi
      .validatePasswordReset(uid, token)
      .then(() => {
        if (!cancelled) {
          setLinkStatus("valid");
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLinkStatus("invalid");
          setStatusMessage(
            err instanceof Error
              ? err.message
              : "Bu şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [uid, token]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!newPassword.trim() || !confirmPassword.trim()) {
      setError("Lütfen yeni şifrenizi iki alana da girin.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Girdiğiniz şifreler birbiriyle eşleşmiyor.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.confirmPasswordReset({
        uid,
        token,
        new_password: newPassword,
      });
      setStatusMessage(res.detail);
      setLinkStatus("success");
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Şifre güncellenemedi. Lütfen kurallara uygun bir şifre deneyin.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-showcase">
        <div className="login-background-shape login-shape-one" />
        <div className="login-background-shape login-shape-two" />
        <div className="login-dot-pattern" />

        <div className="login-brand">
          <img src={formulaLogo} alt="1.5 Adana Formula Student" />
          <div>
            <strong>1.5 ADANA</strong>
            <span>FORMULA STUDENT</span>
          </div>
        </div>

        <div className="login-showcase-content">
          <span className="pitwall-label">PITWALL</span>
          <div className="pitwall-line" />
          <h1>
            Takımın işlerini
            <br />
            tek yerden <span>yönet.</span>
          </h1>
          <p>Görevlerini takip et, projelerine eriş ve takımınla koordineli çalış.</p>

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
          © 2026 1.5 Adana Formula Student. Tüm hakları saklıdır.
        </div>
      </section>

      <section className="login-form-side">
        <div className="login-form-card">
          <div className="login-form-header">
            <h2>Yeni Şifre Belirle</h2>
            <p>
              {linkStatus === "success"
                ? "Şifren güncellendi."
                : "Hesabın için güvenli yeni bir şifre oluştur."}
            </p>
          </div>

          {linkStatus === "checking" && (
            <div className="reset-status-box">
              <p>Bağlantı doğrulanıyor...</p>
            </div>
          )}

          {linkStatus === "invalid" && (
            <div className="reset-status-box">
              <div className="forgot-feedback forgot-feedback--error">
                {statusMessage || "Bu şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş."}
              </div>
              <button
                type="button"
                className="login-submit reset-full-btn"
                onClick={() => navigate("/login")}
              >
                GİRİŞ EKRANINA DÖN
              </button>
            </div>
          )}

          {linkStatus === "success" && (
            <div className="reset-status-box">
              <div className="forgot-feedback forgot-feedback--success reset-success-banner">
                <CheckCircle2 size={18} />
                <span>{statusMessage || "Şifreniz başarıyla güncellendi."}</span>
              </div>
              <button
                type="button"
                className="login-submit reset-full-btn"
                onClick={() => navigate("/login")}
              >
                GİRİŞ YAP
              </button>
            </div>
          )}

          {linkStatus === "valid" && (
            <form className="login-form" onSubmit={handleSubmit}>
              <label className="login-field">
                <span>Yeni Şifre</span>
                <div className="login-input">
                  <LockKeyhole size={19} />
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="En az 8 karakterli yeni şifre"
                  />
                  <button
                    type="button"
                    className="password-button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                  >
                    {showNewPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>

              <label className="login-field">
                <span>Yeni Şifre (Tekrar)</span>
                <div className="login-input">
                  <LockKeyhole size={19} />
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Yeni şifreyi tekrar gir"
                  />
                  <button
                    type="button"
                    className="password-button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                  >
                    {showConfirmPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>

              {error && <div className="forgot-feedback forgot-feedback--error">{error}</div>}

              <button
                type="submit"
                className="login-submit"
                disabled={isSubmitting || !newPassword.trim() || !confirmPassword.trim()}
              >
                {isSubmitting ? "KAYDEDİLİYOR..." : "ŞİFREYİ GÜNCELLE"}
              </button>
            </form>
          )}

          {linkStatus === "valid" && (
            <div className="login-contact">
              Şifreni hatırladın mı?
              <button type="button" onClick={() => navigate("/login")}>
                Giriş ekranına dön.
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
