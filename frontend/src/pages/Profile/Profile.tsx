import { useRef, useState } from "react";
import {
  BriefcaseBusiness,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import { authApi } from "../../api/auth";
import { useAvatar } from "../../contexts/AvatarContext";
import { AVATARS, compressAvatarImage } from "../../utils/avatar";
import { getRoleLabel } from "../../utils/roleLabels";

import "./Profile.css";

export default function Profile() {
  const { data: currentUser, isLoading } = useQuery({
    queryKey: ["me"],
    queryFn: () => authApi.getMe(),
  });

  const {
    selectedAvatarId,
    selectedAvatar,
    avatarSrc,
    isCustomAvatar,
    isSavingAvatar,
    selectAvatar,
    clearAvatar,
  } = useAvatar();

  const [showPicker, setShowPicker] =
    useState(false);
  const [avatarError, setAvatarError] =
    useState<string | null>(null);
  const fileInputRef =
    useRef<HTMLInputElement | null>(null);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  if (isLoading || !currentUser) {
    return (
      <div
        style={{
          padding: "40px",
          color: "var(--text-secondary)",
        }}
      >
        Yükleniyor...
      </div>
    );
  }

  const user = {
    name:
      `${currentUser.first_name} ${currentUser.last_name}`.trim() ||
      currentUser.email,

    initials:
      `${currentUser.first_name?.[0] ?? ""}${
        currentUser.last_name?.[0] ?? ""
      }`.toUpperCase() ||
      currentUser.email[0].toUpperCase(),

    department:
      currentUser.organization?.name ??
      "Belirtilmemiş",

    teamRole:
      (currentUser.unit_name ? `${currentUser.unit_name} - ` : "") +
      getRoleLabel(currentUser.role),

    email: currentUser.email,
  };

  async function runAvatarAction(action: () => Promise<void>, fallbackError: string) {
    setAvatarError(null);
    try {
      await action();
      setShowPicker(false);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : fallbackError;
      setAvatarError(message || fallbackError);
    }
  }

  function handleSelectAvatar(id: string) {
    void runAvatarAction(() => selectAvatar(id), "Avatar kaydedilemedi.");
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    void runAvatarAction(async () => {
      const compressedDataUrl = await compressAvatarImage(file);
      await selectAvatar(compressedDataUrl);
    }, "Fotoğraf yüklenemedi.");
  }

  function handleClearAvatar() {
    void runAvatarAction(() => clearAvatar(), "Avatar kaldırılamadı.");
  }

  async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("Lütfen tüm şifre alanlarını doldurun.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("Yeni şifreler birbiriyle eşleşmiyor.");
      return;
    }

    setIsSavingPassword(true);
    try {
      const response = await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPasswordSuccess(response.detail);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordForm(false);
    } catch (err: unknown) {
      setPasswordError(
        err instanceof Error ? err.message : "Şifre değiştirilemedi.",
      );
    } finally {
      setIsSavingPassword(false);
    }
  }

  return (
    <section className="profile-page">
      <div className="profile-page-header">
        <p className="profile-page-description">
          Hesap bilgilerini ve takım içindeki
          profilini buradan görüntüleyebilirsin.
        </p>
      </div>

      <div className="profile-layout">
        <aside className="profile-overview-card">
          <div className="profile-large-avatar">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={selectedAvatar?.label ?? user.name}
                className="profile-avatar-img"
              />
            ) : (
              user.initials
            )}
          </div>

          <h3>{user.name}</h3>

          <span className="profile-department">
            {user.department}
          </span>

          <span className="profile-member-role">
            {user.teamRole}
          </span>

          <div className="profile-team-badge">
            1.5 Adana Formula Student
          </div>
        </aside>

        <div className="profile-details-card">
          <div className="profile-section-heading">
            <div>
              <h3>Kullanıcı bilgileri</h3>
              <p>
                Takım içindeki temel hesap
                bilgilerin.
              </p>
            </div>
          </div>

          <div className="profile-info-grid">
            <div className="profile-info-item">
              <div className="profile-info-icon">
                <UserRound size={20} />
              </div>

              <div>
                <span>Ad Soyad</span>
                <strong>{user.name}</strong>
              </div>
            </div>

            <div className="profile-info-item">
              <div className="profile-info-icon">
                <BriefcaseBusiness size={20} />
              </div>

              <div>
                <span>Departman</span>
                <strong>
                  {user.department}
                </strong>
              </div>
            </div>

            <div className="profile-info-item">
              <div className="profile-info-icon">
                <ShieldCheck size={20} />
              </div>

              <div>
                <span>Takım Yetkisi</span>
                <strong>{user.teamRole}</strong>
              </div>
            </div>

            <div className="profile-info-item">
              <div className="profile-info-icon">
                <Mail size={20} />
              </div>

              <div>
                <span>E-posta</span>
                <strong>{user.email}</strong>
              </div>
            </div>
          </div>

          <div className="profile-theme-section">
            <div>
              <span className="profile-section-kicker">
                PROFİL GÖRÜNÜMÜ
              </span>

              <h3>Profil fotoğrafı ve avatar</h3>

              <p>
                Kendi fotoğrafını yükleyebilir veya Formula pilotu temalı
                9 standart avatardan birini seçebilirsin — tüm takım arkadaşlarınla
                senkronize edilir.
              </p>
            </div>

            <div className="profile-avatar-actions">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={handleFileChange}
              />

              <button
                type="button"
                className="profile-theme-button profile-theme-button--outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSavingAvatar}
              >
                <Upload size={14} />
                {isSavingAvatar ? "Kaydediliyor..." : "Fotoğraf yükle"}
              </button>

              <button
                type="button"
                className="profile-theme-button profile-theme-button--active"
                onClick={() =>
                  setShowPicker(
                    (previous) => !previous,
                  )
                }
                disabled={isSavingAvatar}
              >
                {avatarSrc
                  ? "Avatarı değiştir"
                  : "Avatar seç"}
              </button>

              {avatarSrc && (
                <button
                  type="button"
                  className="profile-theme-button profile-theme-button--danger"
                  onClick={handleClearAvatar}
                  disabled={isSavingAvatar}
                  title="Profil fotoğrafını kaldır"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>

          {avatarError && (
            <div className="profile-avatar-error">
              {avatarError}
            </div>
          )}

          {showPicker && (
            <div className="avatar-picker">
              <div className="avatar-picker-header">
                <p className="avatar-picker-title">
                  Standart avatarlar veya kendi fotoğrafın
                </p>
                {isCustomAvatar && (
                  <span className="avatar-custom-badge">Özel fotoğraf aktif</span>
                )}
              </div>

              <div className="avatar-picker-grid">
                {AVATARS.map((avatar) => (
                  <button
                    key={avatar.id}
                    type="button"
                    className={`avatar-picker-item ${
                      selectedAvatarId === avatar.id
                        ? "selected"
                        : ""
                    }`}
                    onClick={() =>
                      handleSelectAvatar(
                        avatar.id,
                      )
                    }
                    disabled={isSavingAvatar}
                    title={avatar.label}
                  >
                    <img
                      src={avatar.src}
                      alt={avatar.label}
                    />

                    {selectedAvatarId ===
                      avatar.id && (
                      <span className="avatar-picker-check">
                        ✓
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="profile-theme-section">
            <div>
              <span className="profile-section-kicker">GÜVENLİK</span>
              <h3>Hesap şifresi</h3>
              <p>
                Hesabının güvenliği için mevcut şifreni doğrulayarak dilediğin zaman yeni şifre belirleyebilirsin.
              </p>
            </div>

            <button
              type="button"
              className="profile-theme-button profile-theme-button--outline"
              onClick={() => {
                setShowPasswordForm((prev) => !prev);
                setPasswordError(null);
              }}
            >
              <KeyRound size={14} />
              {showPasswordForm ? "Vazgeç" : "Şifre değiştir"}
            </button>
          </div>

          {passwordSuccess && (
            <div className="profile-password-feedback profile-password-feedback--success">
              {passwordSuccess}
            </div>
          )}

          {passwordError && (
            <div className="profile-avatar-error">{passwordError}</div>
          )}

          {showPasswordForm && (
            <form className="profile-password-form" onSubmit={handleChangePassword}>
              <label className="profile-password-field">
                <span>Mevcut Şifre</span>
                <div className="profile-password-input-wrap">
                  <input
                    type={showCurrentPwd ? "text" : "password"}
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    placeholder="Mevcut şifreni gir"
                  />
                  <button
                    type="button"
                    className="profile-password-toggle"
                    onClick={() => setShowCurrentPwd((prev) => !prev)}
                  >
                    {showCurrentPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <label className="profile-password-field">
                <span>Yeni Şifre</span>
                <div className="profile-password-input-wrap">
                  <input
                    type={showNewPwd ? "text" : "password"}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="En az 8 karakterli yeni şifre"
                  />
                  <button
                    type="button"
                    className="profile-password-toggle"
                    onClick={() => setShowNewPwd((prev) => !prev)}
                  >
                    {showNewPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <label className="profile-password-field">
                <span>Yeni Şifre (Tekrar)</span>
                <div className="profile-password-input-wrap">
                  <input
                    type={showNewPwd ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Yeni şifreyi tekrar gir"
                  />
                </div>
              </label>

              <div className="profile-password-actions">
                <button
                  type="submit"
                  className="profile-theme-button profile-theme-button--active"
                  disabled={isSavingPassword}
                >
                  {isSavingPassword ? "Güncelleniyor..." : "Şifreyi güncelle"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}