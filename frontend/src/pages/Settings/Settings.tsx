import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { authApi } from "../../api/auth";
import { useAuth } from "../../contexts/AuthContext";
import {
  ArrowRightLeft,
  Bell,
  Moon,
  Sun,
  UserRound,
  Users,
  Shield,
  Crown,
  UserCheck,
  UserX,
  Plus,
  Trash2,
  Pencil,
  Archive,
  FolderKanban,
  Building2,
  Check,
  AlertCircle,
  X,
} from "lucide-react";
import { metadataApi } from "../../api/metadata";
import type { Member, CreateUnitPayload } from "../../api/metadata";
import type { Unit, Project } from "../../types/task";
import AvatarContent from "../../components/AvatarContent/AvatarContent";
import { getRoleLabel } from "../../utils/roleLabels";
import "./Settings.css";

type Theme = "light" | "dark";
type AdminTab = "members" | "pending" | "units" | "projects";

const PRESET_COLORS = [
  "#3b82f6", // Mavi
  "#ef4444", // Kırmızı
  "#f59e0b", // Amber
  "#10b981", // Yeşil
  "#8b5cf6", // Mor
  "#06b6d4", // Cyan
  "#ec4899", // Pembe
  "#64748b", // Gri
];

export default function Settings() {
  const queryClient = useQueryClient();
  const { updateUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const { data: currentUser } = useQuery({
    queryKey: ["me"],
    queryFn: () => authApi.getMe(),
  });

  const isCaptain = currentUser?.role === "captain";

  const { data: members = [] } = useQuery({
    queryKey: ["members"],
    queryFn: () => metadataApi.getMembers(),
  });

  const { data: pendingMembers = [] } = useQuery({
    queryKey: ["pendingMembers"],
    queryFn: () => metadataApi.getMembers("pending"),
    enabled: isCaptain,
  });

  const { data: units = [] } = useQuery({
    queryKey: ["units"],
    queryFn: () => metadataApi.getUnits(),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects", "all"],
    queryFn: () => metadataApi.getProjects(true),
  });

  // Tema
  const [theme, setTheme] = useState<Theme>(() => {
    const savedTheme = localStorage.getItem("pitwall-theme");
    return savedTheme === "dark" ? "dark" : "light";
  });

  // Bildirim Tercihleri
  const [taskNotifications, setTaskNotifications] = useState(true);
  const [announcementNotifications, setAnnouncementNotifications] = useState(true);
  const [deadlineNotifications, setDeadlineNotifications] = useState(true);

  // Kaptan Yönetim Sekmesi (URL ?tab= ile senkron)
  const tabParam = searchParams.get("tab");
  const adminTab: AdminTab =
    tabParam === "pending" || tabParam === "units" || tabParam === "projects"
      ? tabParam
      : "members";

  const setAdminTab = (nextTab: AdminTab) => {
    const next = new URLSearchParams(searchParams);
    if (nextTab === "members") {
      next.delete("tab");
    } else {
      next.set("tab", nextTab);
    }
    setSearchParams(next, { replace: true });
  };

  // Kaptanlık Devri Modal State'leri
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState<string>("");
  const [transferDemoteRole, setTransferDemoteRole] = useState<"department_lead" | "lead" | "member">("department_lead");

  // Modallar ve Form State'leri
  const [isUnitModalOpen, setIsUnitModalOpen] = useState(false);
  const [unitName, setUnitName] = useState("");
  const [unitCode, setUnitCode] = useState("");
  const [unitColor, setUnitColor] = useState(PRESET_COLORS[0]);
  const [unitParent, setUnitParent] = useState<string>("");

  // Birim Düzenleme State'leri
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [isEditUnitModalOpen, setIsEditUnitModalOpen] = useState(false);
  const [editUnitName, setEditUnitName] = useState("");
  const [editUnitCode, setEditUnitCode] = useState("");
  const [editUnitColor, setEditUnitColor] = useState(PRESET_COLORS[0]);
  const [editUnitParent, setEditUnitParent] = useState<string>("");

  // Birim Silme Modalı State'leri
  const [deletingUnit, setDeletingUnit] = useState<Unit | null>(null);
  const [deleteMode, setDeleteMode] = useState<"transfer" | "force">("transfer");
  const [deleteTransferTargetId, setDeleteTransferTargetId] = useState<string>("");
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null);

  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectColor, setProjectColor] = useState(PRESET_COLORS[0]);

  // Proje Düzenleme State'leri
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [isEditProjectModalOpen, setIsEditProjectModalOpen] = useState(false);
  const [editProjectName, setEditProjectName] = useState("");
  const [editProjectDescription, setEditProjectDescription] = useState("");
  const [editProjectColor, setEditProjectColor] = useState(PRESET_COLORS[0]);

  // Hata ve Bilgi Mesajları
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Onay bekleyenler için geçici seçim state'i (user_id -> {unit_id, role})
  const [pendingSelections, setPendingSelections] = useState<Record<number, { unit_id: number | null; role: string }>>({});

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("pitwall-theme", theme);
  }, [theme]);

  // Otomatik mesaj gizleme
  useEffect(() => {
    if (errorMessage || successMessage) {
      const timer = setTimeout(() => {
        setErrorMessage(null);
        setSuccessMessage(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [errorMessage, successMessage]);

  // MUTASYONLAR
  const updateMemberMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => metadataApi.updateMember(id, data),
    onSuccess: (updatedUser) => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["pendingMembers"] });
      queryClient.invalidateQueries({ queryKey: ["me"] });
      queryClient.invalidateQueries({ queryKey: ["units"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      if (updatedUser && updatedUser.id === currentUser?.id) {
        updateUser(updatedUser);
        queryClient.setQueryData(["me"], updatedUser);
      }
      setSuccessMessage("Üye bilgileri başarıyla güncellendi.");
    },
    onError: (err: any) => {
      setErrorMessage(err.message || "Üye güncellenirken bir hata oluştu.");
    },
  });

  const transferCaptainMutation = useMutation({
    mutationFn: (payload: { new_captain_id: number; demote_role: "department_lead" | "lead" | "member" }) =>
      metadataApi.transferCaptain(payload),
    onSuccess: (data) => {
      updateUser(data.previous_captain);
      queryClient.setQueryData(["me"], data.previous_captain);
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["pendingMembers"] });
      queryClient.invalidateQueries({ queryKey: ["units"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      setIsTransferModalOpen(false);
      setTransferTargetId("");
      setTransferDemoteRole("department_lead");
      setAdminTab("members");
      setSuccessMessage("Kaptanlık yetkisi başarıyla devredildi.");
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || "Kaptanlık devredilirken bir hata oluştu.");
    },
  });

  const deleteMemberMutation = useMutation({
    mutationFn: (id: number) => metadataApi.deleteMember(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["pendingMembers"] });
      queryClient.invalidateQueries({ queryKey: ["units"] });
      setSuccessMessage("Üye başarıyla pasife alındı.");
    },
    onError: (err: any) => {
      setErrorMessage(err.message || "İşlem başarısız oldu.");
    },
  });

  const refreshUnitCaches = () => {
    queryClient.invalidateQueries({ queryKey: ["units"] });
    queryClient.invalidateQueries({ queryKey: ["members"] });
    queryClient.invalidateQueries({ queryKey: ["me"] });
    authApi
      .getMe()
      .then((me) => updateUser(me))
      .catch(() => {});
  };

  const createUnitMutation = useMutation({
    mutationFn: (data: any) => metadataApi.createUnit(data),
    onSuccess: () => {
      refreshUnitCaches();
      setIsUnitModalOpen(false);
      setUnitName("");
      setUnitCode("");
      setUnitColor(PRESET_COLORS[0]);
      setUnitParent("");
      setSuccessMessage("Yeni birim başarıyla oluşturuldu.");
    },
    onError: (err: any) => {
      setErrorMessage(err.message || "Birim oluşturulurken hata oluştu.");
    },
  });

  const deleteUnitMutation = useMutation({
    mutationFn: ({
      id,
      options,
    }: {
      id: number;
      options?: { transferTo?: number; force?: boolean };
    }) => metadataApi.deleteUnit(id, options),
    onSuccess: (_data, variables) => {
      refreshUnitCaches();
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setDeletingUnit(null);
      setDeleteModalError(null);
      if (variables.options?.transferTo) {
        setSuccessMessage("Birim içeriği hedef birime taşındı ve birim silindi.");
      } else {
        setSuccessMessage("Birim başarıyla silindi.");
      }
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Birim silinemedi.";
      setDeleteModalError(msg);
      setErrorMessage(msg);
    },
  });

  const updateUnitMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CreateUnitPayload> }) =>
      metadataApi.updateUnit(id, data),
    onSuccess: () => {
      refreshUnitCaches();
      setIsEditUnitModalOpen(false);
      setEditingUnit(null);
      setSuccessMessage("Birim başarıyla güncellendi.");
    },
    onError: (err: any) => {
      setErrorMessage(err.message || "Birim güncellenemedi.");
    },
  });

  const createProjectMutation = useMutation({
    mutationFn: (data: any) => metadataApi.createProject(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects", "all"] });
      setIsProjectModalOpen(false);
      setProjectName("");
      setProjectDescription("");
      setSuccessMessage("Proje başarıyla oluşturuldu.");
    },
    onError: (err: any) => {
      setErrorMessage(err.message || "Proje oluşturulamadı.");
    },
  });

  const updateProjectMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => metadataApi.updateProject(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects", "all"] });
      setIsEditProjectModalOpen(false);
      setEditingProject(null);
      setSuccessMessage("Proje başarıyla güncellendi.");
    },
    onError: (err: any) => {
      setErrorMessage(err.message || "Proje güncellenemedi.");
    },
  });

  const deleteProjectMutation = useMutation({
    mutationFn: (id: number) => metadataApi.deleteProject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["projects", "all"] });
      setSuccessMessage("Proje başarıyla silindi.");
    },
    onError: (err: any) => {
      setErrorMessage(err.message || "Proje silinemedi.");
    },
  });

  // Handler: Birim Ekleme
  const handleCreateUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitName.trim()) return;
    createUnitMutation.mutate({
      name: unitName.trim(),
      code: unitCode.trim(),
      color: unitColor,
      parent: unitParent ? parseInt(unitParent) : null,
    });
  };

  // Handler: Birim Düzenleme
  const handleOpenEditUnit = (u: Unit) => {
    setEditingUnit(u);
    setEditUnitName(u.name || "");
    setEditUnitCode(u.code || "");
    setEditUnitColor(u.color || PRESET_COLORS[0]);
    setEditUnitParent(u.parent ? String(u.parent) : "");
    setIsEditUnitModalOpen(true);
  };

  const handleUpdateUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit || !editUnitName.trim()) return;
    updateUnitMutation.mutate({
      id: editingUnit.id,
      data: {
        name: editUnitName.trim(),
        code: editUnitCode.trim(),
        color: editUnitColor,
        parent: editUnitParent ? parseInt(editUnitParent) : null,
      },
    });
  };

  const getDescendantUnitIds = (rootId: number): Set<number> => {
    const blocked = new Set<number>([rootId]);
    let added = true;
    while (added) {
      added = false;
      for (const item of units) {
        if (item.parent && blocked.has(item.parent) && !blocked.has(item.id)) {
          blocked.add(item.id);
          added = true;
        }
      }
    }
    return blocked;
  };

  const getTransferCandidates = (unit: Unit): Unit[] => {
    const blockedIds = getDescendantUnitIds(unit.id);
    return units.filter((item) => !blockedIds.has(item.id));
  };

  const handleOpenDeleteUnit = (u: Unit) => {
    const candidates = getTransferCandidates(u);
    const defaultTarget =
      (u.parent && candidates.find((c) => c.id === u.parent)) || candidates[0];
    setDeletingUnit(u);
    setDeleteModalError(null);
    setDeleteTransferTargetId(defaultTarget ? String(defaultTarget.id) : "");
    setDeleteMode(candidates.length > 0 ? "transfer" : "force");
  };

  const handleConfirmDeleteUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingUnit) return;
    setDeleteModalError(null);

    const taskTotal = deletingUnit.total_task_count ?? deletingUnit.task_count ?? 0;
    const childTotal =
      deletingUnit.child_unit_count ??
      units.filter((item) => item.parent === deletingUnit.id).length;
    const hasContents = taskTotal > 0 || childTotal > 0;

    if (!hasContents) {
      deleteUnitMutation.mutate({ id: deletingUnit.id });
      return;
    }

    if (deleteMode === "transfer") {
      if (!deleteTransferTargetId) {
        setDeleteModalError("Lütfen görevlerin taşınacağı hedef birimi seçin.");
        return;
      }
      deleteUnitMutation.mutate({
        id: deletingUnit.id,
        options: { transferTo: parseInt(deleteTransferTargetId, 10) },
      });
      return;
    }

    deleteUnitMutation.mutate({
      id: deletingUnit.id,
      options: { force: true },
    });
  };

  // Handler: Proje Ekleme
  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim()) return;
    createProjectMutation.mutate({
      name: projectName.trim(),
      description: projectDescription.trim(),
      color: projectColor,
    });
  };

  // Handler: Proje Düzenleme
  const handleOpenEditProject = (p: Project) => {
    setEditingProject(p);
    setEditProjectName(p.name || "");
    setEditProjectDescription(p.description || "");
    setEditProjectColor(p.color || PRESET_COLORS[0]);
    setIsEditProjectModalOpen(true);
  };

  const handleUpdateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject || !editProjectName.trim()) return;
    updateProjectMutation.mutate({
      id: editingProject.id,
      data: {
        name: editProjectName.trim(),
        description: editProjectDescription.trim(),
        color: editProjectColor,
      },
    });
  };

  // Handler: Onaylama
  const handleApproveMember = (member: Member) => {
    const selection = pendingSelections[member.id] || {
      unit_id: units[0]?.id || null,
      role: "member",
    };
    updateMemberMutation.mutate({
      id: member.id,
      data: {
        is_active: true,
        unit_id: selection.unit_id,
        role: selection.role,
      },
    });
  };

  const activeCaptains = members.filter((m) => m.role === "captain" && m.is_active !== false);
  const captainCandidates = members.filter((m) => m.id !== currentUser?.id && m.is_active !== false);

  const handleOpenTransferModal = () => {
    const defaultCandidate = captainCandidates.find((m) => m.role !== "captain") || captainCandidates[0];
    setTransferTargetId(defaultCandidate ? String(defaultCandidate.id) : "");
    setTransferDemoteRole("department_lead");
    setIsTransferModalOpen(true);
  };

  const handleTransferCaptain = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTargetId) return;
    transferCaptainMutation.mutate({
      new_captain_id: parseInt(transferTargetId, 10),
      demote_role: transferDemoteRole,
    });
  };

  return (
    <section className="settings-page">
      <div className="settings-header">
        <span className="settings-label">HESAP & ORGANİZASYON</span>
        <h2>Ayarlar ve Yönetim</h2>
        <p>Uygulama görünümünü, bildirim tercihlerini ve organizasyon ayarlarını buradan yönetebilirsin.</p>
      </div>

      {/* Başarı / Hata Bildirim Toast */}
      {successMessage && (
        <div className="settings-alert settings-alert-success">
          <Check size={18} />
          <span>{successMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="settings-alert settings-alert-error">
          <AlertCircle size={18} />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="settings-layout">
        {/* Görünüm Kartı */}
        <div className="settings-card">
          <div className="settings-card-heading">
            <div className="settings-heading-icon">
              <Sun size={20} />
            </div>
            <div>
              <h3>Görünüm</h3>
              <p>Pitwall temasını kişisel tercihine göre ayarla.</p>
            </div>
          </div>
          <div className="theme-options">
            <button
              type="button"
              className={`theme-option ${theme === "light" ? "active" : ""}`}
              onClick={() => setTheme("light")}
            >
              <div className="theme-option-icon">
                <Sun size={22} />
              </div>
              <div>
                <strong>Açık Tema</strong>
                <span>Daha aydınlık arayüz</span>
              </div>
            </button>
            <button
              type="button"
              className={`theme-option ${theme === "dark" ? "active" : ""}`}
              onClick={() => setTheme("dark")}
            >
              <div className="theme-option-icon">
                <Moon size={22} />
              </div>
              <div>
                <strong>Koyu Tema</strong>
                <span>Düşük ışık için koyu görünüm</span>
              </div>
            </button>
          </div>
        </div>

        {/* Bildirim Tercihleri Kartı */}
        <div className="settings-card">
          <div className="settings-card-heading">
            <div className="settings-heading-icon">
              <Bell size={20} />
            </div>
            <div>
              <h3>Bildirimler</h3>
              <p>Hangi durumlarda bildirim almak istediğini belirle.</p>
            </div>
          </div>
          <div className="settings-rows">
            <label className="settings-row">
              <div>
                <strong>Görev güncellemeleri</strong>
                <span>Yeni bir görev atandığında veya durum değiştiğinde.</span>
              </div>
              <input
                type="checkbox"
                checked={taskNotifications}
                onChange={(e) => setTaskNotifications(e.target.checked)}
              />
            </label>
            <label className="settings-row">
              <div>
                <strong>Duyuru bildirimleri</strong>
                <span>Takım tarafından yeni bir duyuru yayınlandığında.</span>
              </div>
              <input
                type="checkbox"
                checked={announcementNotifications}
                onChange={(e) => setAnnouncementNotifications(e.target.checked)}
              />
            </label>
            <label className="settings-row">
              <div>
                <strong>Teslim tarihi uyarıları</strong>
                <span>Görev teslim tarihi yaklaştığında.</span>
              </div>
              <input
                type="checkbox"
                checked={deadlineNotifications}
                onChange={(e) => setDeadlineNotifications(e.target.checked)}
              />
            </label>
          </div>
        </div>

        {/* Hesap Bilgileri Kartı */}
        <div className="settings-card account-settings-card">
          <div className="settings-card-heading">
            <div className="settings-heading-icon">
              <UserRound size={20} />
            </div>
            <div>
              <h3>Hesap</h3>
              <p>Hesabına ait temel profil bilgileri.</p>
            </div>
          </div>
          <div className="settings-account-info">
            <div>
              <span>Ad Soyad</span>
              <strong>
                {currentUser
                  ? `${currentUser.first_name} ${currentUser.last_name}`.trim() || currentUser.email
                  : "—"}
              </strong>
            </div>
            <div>
              <span>Departman / Takım</span>
              <strong>{currentUser?.organization?.name ?? "Belirtilmemiş"}</strong>
            </div>
            <div>
              <span>E-posta</span>
              <strong>{currentUser?.email ?? "—"}</strong>
            </div>
            <div>
              <span>Sistem Rolü</span>
              <strong>
                <span className={`role-badge role-${currentUser?.role || "member"}`}>
                  {getRoleLabel(currentUser?.role)}
                </span>
              </strong>
            </div>
          </div>
        </div>

        {/* KAPTAN YÖNETİM PANELİ (Veya Normal Üyeler İçin Takım Listesi) */}
        <div className="settings-card full-width-card">
          <div className="settings-card-heading flex-between">
            <div style={{ display: "flex", alignItems: "center", gap: "13px" }}>
              <div className="settings-heading-icon captain-icon-bg">
                {isCaptain ? <Shield size={20} color="#f59e0b" /> : <Users size={20} />}
              </div>
              <div>
                <h3>{isCaptain ? "Organizasyon ve Kaptan Yönetim Paneli" : `${currentUser?.organization?.name || "Takım"} Üyeleri`}</h3>
                <p>
                  {isCaptain
                    ? "Birimler, projeler, üye rolleri ve yeni kayıt onaylarını doğrudan buradan yönetebilirsiniz."
                    : "Organizasyonundaki yöneticiler, takım arkadaşları ve alt birimler."}
                </p>
              </div>
            </div>

            {/* Kaptan Sekmeleri */}
            {isCaptain && (
              <div className="admin-tabs">
                <button
                  type="button"
                  className={`admin-tab-btn ${adminTab === "members" ? "active" : ""}`}
                  onClick={() => setAdminTab("members")}
                >
                  <Users size={15} />
                  Üyeler ({members.length})
                </button>
                <button
                  type="button"
                  className={`admin-tab-btn ${adminTab === "pending" ? "active" : ""}`}
                  onClick={() => setAdminTab("pending")}
                >
                  <UserCheck size={15} />
                  Onay Bekleyenler
                  {pendingMembers.length > 0 && <span className="tab-counter-badge">{pendingMembers.length}</span>}
                </button>
                <button
                  type="button"
                  className={`admin-tab-btn ${adminTab === "units" ? "active" : ""}`}
                  onClick={() => setAdminTab("units")}
                >
                  <Building2 size={15} />
                  Birimler ({units.length})
                </button>
                <button
                  type="button"
                  className={`admin-tab-btn ${adminTab === "projects" ? "active" : ""}`}
                  onClick={() => setAdminTab("projects")}
                >
                  <FolderKanban size={15} />
                  Projeler ({projects.length})
                </button>
              </div>
            )}
          </div>

          <div className="admin-panel-content">
            {/* 1. ÜYELER VE YETKİLER SEKMESİ */}
            {(!isCaptain || adminTab === "members") && (
              <div className="members-admin-section">
                {isCaptain ? (
                  <div className="captain-handover-bar">
                    <div className="captain-handover-info">
                      <Crown size={18} color="#f59e0b" />
                      <div>
                        <strong>
                          Mevcut Kaptan{activeCaptains.length > 1 ? "lar" : ""}:{" "}
                          {activeCaptains.length > 0
                            ? activeCaptains
                                .map((c) => `${c.first_name} ${c.last_name}`.trim() || c.username)
                                .join(", ")
                            : "—"}
                        </strong>
                        <span>
                          Kaptanlığı başka bir üyeye devredebilir veya tablodan üyelere Kaptan / Birim Lideri rolü atayabilirsiniz.
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="captain-transfer-btn"
                      disabled={captainCandidates.length === 0}
                      onClick={handleOpenTransferModal}
                      title={
                        captainCandidates.length === 0
                          ? "Devredilebilecek başka aktif üye bulunmuyor."
                          : "Kaptanlığı başka bir üyeye devret"
                      }
                    >
                      <ArrowRightLeft size={15} />
                      Kaptanlığı Devret
                    </button>
                  </div>
                ) : (
                  <div className="settings-readonly-hint">
                    <Shield size={15} />
                    <span>
                      Yeni birim ekleme, üye onaylama ve kaptan/rol değişiklikleri yalnızca mevcut Kaptan hesabı tarafından bu ekrandan yapılabilir.
                    </span>
                  </div>
                )}

                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Üye</th>
                        <th>E-posta</th>
                        <th>Birim / Takım</th>
                        <th>Rol / Yetki</th>
                        {isCaptain && <th>İşlem</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((m) => (
                        <tr key={m.id}>
                          <td>
                            <div className="table-user-cell">
                              <div className="member-avatar-small">
                                <AvatarContent
                                  avatar={m.avatar}
                                  initials={
                                    m.first_name
                                      ? `${m.first_name[0]}${m.last_name[0]}`.toUpperCase()
                                      : m.email[0].toUpperCase()
                                  }
                                  alt={m.first_name ? `${m.first_name} ${m.last_name}` : m.username}
                                />
                              </div>
                              <strong>
                                {m.first_name ? `${m.first_name} ${m.last_name}` : m.username}
                                {m.id === currentUser?.id && <span className="you-pill">Sen</span>}
                              </strong>
                            </div>
                          </td>
                          <td className="text-secondary">{m.email}</td>
                          <td>
                            {isCaptain ? (
                              <select
                                className="table-select"
                                value={m.unit_id || ""}
                                onChange={(e) =>
                                  updateMemberMutation.mutate({
                                    id: m.id,
                                    data: { unit_id: e.target.value ? parseInt(e.target.value) : null },
                                  })
                                }
                              >
                                <option value="">Birim Yok</option>
                                {units.map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="unit-tag">{m.unit_name || "—"}</span>
                            )}
                          </td>
                          <td>
                            {isCaptain && (m.id !== currentUser?.id || activeCaptains.length > 1) ? (
                              <select
                                className="table-select"
                                value={m.role}
                                onChange={(e) =>
                                  updateMemberMutation.mutate({
                                    id: m.id,
                                    data: { role: e.target.value },
                                  })
                                }
                              >
                                <option value="member">Üye</option>
                                <option value="lead">Birim Kaptanı</option>
                                <option value="department_lead">Departman Kaptanı</option>
                                <option value="captain">Genel Kaptan</option>
                              </select>
                            ) : (
                              <span className={`role-badge role-${m.role}`}>
                                {getRoleLabel(m.role)}
                              </span>
                            )}
                          </td>
                          {isCaptain && (
                            <td>
                              {m.id !== currentUser?.id ? (
                                <button
                                  type="button"
                                  className="action-btn-danger"
                                  title="Pasife Al"
                                  onClick={() => {
                                    if (window.confirm(`${m.first_name || m.username} adlı üyeyi pasife almak istiyor musunuz?`)) {
                                      deleteMemberMutation.mutate(m.id);
                                    }
                                  }}
                                >
                                  <UserX size={15} />
                                </button>
                              ) : (
                                <span className="text-muted" style={{ fontSize: "11px" }}>Korumalı</span>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 2. ONAY BEKLEYENLER SEKMESİ */}
            {isCaptain && adminTab === "pending" && (
              <div className="pending-admin-section">
                {pendingMembers.length === 0 ? (
                  <div className="empty-state-box">
                    <UserCheck size={36} color="var(--text-muted)" />
                    <h4>Onay bekleyen başvuru yok</h4>
                    <p>Yeni bir öğrenci sisteme kayıt olduğunda burada listelenecektir.</p>
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Başvuran</th>
                          <th>E-posta</th>
                          <th>Atanacak Birim</th>
                          <th>Atanacak Rol</th>
                          <th>Onay</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendingMembers.map((m) => {
                          const currentSel = pendingSelections[m.id] || {
                            unit_id: units[0]?.id || null,
                            role: "member",
                          };
                          return (
                            <tr key={m.id}>
                              <td>
                                <div className="table-user-cell">
                                  <div className="member-avatar-small pending-avatar">
                                    {m.first_name ? `${m.first_name[0]}${m.last_name[0]}`.toUpperCase() : m.email[0].toUpperCase()}
                                  </div>
                                  <div>
                                    <strong>{m.first_name ? `${m.first_name} ${m.last_name}` : m.username}</strong>
                                    <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                                      Kayıt: {m.date_joined ? new Date(m.date_joined).toLocaleDateString("tr-TR") : "Yeni"}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="text-secondary">{m.email}</td>
                              <td>
                                <select
                                  className="table-select"
                                  value={currentSel.unit_id || ""}
                                  onChange={(e) =>
                                    setPendingSelections((prev) => ({
                                      ...prev,
                                      [m.id]: {
                                        ...currentSel,
                                        unit_id: e.target.value ? parseInt(e.target.value) : null,
                                      },
                                    }))
                                  }
                                >
                                  {units.map((u) => (
                                    <option key={u.id} value={u.id}>
                                      {u.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td>
                                <select
                                  className="table-select"
                                  value={currentSel.role}
                                  onChange={(e) =>
                                    setPendingSelections((prev) => ({
                                      ...prev,
                                      [m.id]: {
                                        ...currentSel,
                                        role: e.target.value,
                                      },
                                    }))
                                  }
                                >
                                  <option value="member">Üye</option>
                                  <option value="lead">Birim Kaptanı</option>
                                  <option value="department_lead">Departman Kaptanı</option>
                                </select>
                              </td>
                              <td>
                                <div style={{ display: "flex", gap: "6px" }}>
                                  <button
                                    type="button"
                                    className="action-btn-success"
                                    title="Onayla ve Takıma Ekle"
                                    onClick={() => handleApproveMember(m)}
                                  >
                                    <Check size={16} /> Onayla
                                  </button>
                                  <button
                                    type="button"
                                    className="action-btn-danger"
                                    title="Reddet"
                                    onClick={() => {
                                      if (window.confirm("Bu başvuruyu reddetmek istediğinize emin misiniz?")) {
                                        deleteMemberMutation.mutate(m.id);
                                      }
                                    }}
                                  >
                                    <X size={16} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* 3. BİRİMLER VE HİYERARŞİ SEKMESİ */}
            {isCaptain && adminTab === "units" && (
              <div className="units-admin-section">
                <div className="section-top-actions">
                  <p>Organizasyondaki ana departmanları ve alt takımları yönetin.</p>
                  <button
                    type="button"
                    className="primary-btn-action"
                    onClick={() => setIsUnitModalOpen(true)}
                  >
                    <Plus size={16} /> Yeni Birim Ekle
                  </button>
                </div>

                <div className="units-grid">
                  {units.map((u) => (
                    <div key={u.id} className="unit-card-item">
                      <div className="unit-card-color-strip" style={{ backgroundColor: u.color || "var(--accent)" }} />
                      <div className="unit-card-content">
                        <div className="unit-card-header">
                          <div>
                            <h4>{u.name}</h4>
                            <span className="unit-code-badge">{u.code || "KODSUZ"}</span>
                          </div>
                          <div style={{ display: "flex", gap: "4px" }}>
                            <button
                              type="button"
                              className="unit-action-btn"
                              title="Birimi Düzenle"
                              onClick={() => handleOpenEditUnit(u)}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="unit-delete-btn"
                              title="Birimi Sil"
                              onClick={() => handleOpenDeleteUnit(u)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <div className="unit-card-meta">
                          <span>Üst Birim: <strong>{u.parent_name || "KÖK DEPARTMAN"}</strong></span>
                          <span>
                            {u.member_count || 0} Üye ·{" "}
                            {(u.total_task_count ?? u.task_count ?? 0) > (u.task_count || 0)
                              ? `${u.task_count || 0} Aktif (${u.total_task_count} Toplam) Görev`
                              : `${u.task_count || 0} Aktif Görev`}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. PROJELER SEKMESİ */}
            {isCaptain && adminTab === "projects" && (
              <div className="projects-admin-section">
                <div className="section-top-actions">
                  <p>Takımın üzerinde çalıştığı projeleri ve durumlarını yönetin.</p>
                  <button
                    type="button"
                    className="primary-btn-action"
                    onClick={() => setIsProjectModalOpen(true)}
                  >
                    <Plus size={16} /> Yeni Proje Ekle
                  </button>
                </div>

                <div className="projects-admin-grid">
                  {projects.map((p: any) => (
                    <div key={p.id} className={`project-admin-card ${p.is_archived ? "is-archived" : ""}`}>
                      <div className="project-admin-header">
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span className="color-dot" style={{ backgroundColor: p.color || "#3b82f6" }} />
                          <h4>{p.name}</h4>
                        </div>
                        {p.is_archived && <span className="archived-pill">Arşivlendi</span>}
                      </div>
                      <p className="project-desc">{p.description || "Açıklama girilmemiş."}</p>
                      <div className="project-card-footer" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <button
                          type="button"
                          className="toggle-archive-btn"
                          onClick={() =>
                            updateProjectMutation.mutate({
                              id: p.id,
                              data: { is_archived: !p.is_archived },
                            })
                          }
                        >
                          <Archive size={14} />
                          {p.is_archived ? "Arşivden Çıkar" : "Arşivle"}
                        </button>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <button
                            type="button"
                            className="project-action-btn"
                            title="Projeyi Düzenle"
                            onClick={() => handleOpenEditProject(p)}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="project-action-btn danger"
                            title="Projeyi Sil"
                            onClick={() => {
                              if (window.confirm(`"${p.name}" projesini silmek istediğinize emin misiniz?`)) {
                                deleteProjectMutation.mutate(p.id);
                              }
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* YENİ BİRİM EKLEME MODALI */}
      {isUnitModalOpen && (
        <div className="settings-modal-overlay">
          <div className="settings-modal">
            <div className="settings-modal-header">
              <h3>Yeni Birim Ekle</h3>
              <button type="button" className="close-btn" onClick={() => setIsUnitModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateUnit} className="settings-modal-form">
              <div className="form-group">
                <label>Birim / Takım Adı *</label>
                <input
                  type="text"
                  placeholder="Örn: Telemetri, Aerodinamik"
                  required
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Kısa Kod</label>
                <input
                  type="text"
                  placeholder="Örn: TLM"
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Üst Birim (Hiyerarşi)</label>
                <select value={unitParent} onChange={(e) => setUnitParent(e.target.value)}>
                  <option value="">KÖK BİRİM (Ana Departman)</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Renk</label>
                <div className="color-palette">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-preset-btn ${unitColor === c ? "selected" : ""}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setUnitColor(c)}
                    />
                  ))}
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={() => setIsUnitModalOpen(false)}>
                  İptal
                </button>
                <button type="submit" className="btn-submit" disabled={createUnitMutation.isPending}>
                  {createUnitMutation.isPending ? "Ekleniyor..." : "Birimi Oluştur"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* YENİ PROJE EKLEME MODALI */}
      {isProjectModalOpen && (
        <div className="settings-modal-overlay">
          <div className="settings-modal">
            <div className="settings-modal-header">
              <h3>Yeni Proje Ekle</h3>
              <button type="button" className="close-btn" onClick={() => setIsProjectModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="settings-modal-form">
              <div className="form-group">
                <label>Proje Adı *</label>
                <input
                  type="text"
                  placeholder="Örn: 2026 Rollout, SES Şasi Raporu"
                  required
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Açıklama</label>
                <textarea
                  placeholder="Proje hakkında kısa bilgi..."
                  rows={3}
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Renk</label>
                <div className="color-palette">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-preset-btn ${projectColor === c ? "selected" : ""}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setProjectColor(c)}
                    />
                  ))}
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={() => setIsProjectModalOpen(false)}>
                  İptal
                </button>
                <button type="submit" className="btn-submit" disabled={createProjectMutation.isPending}>
                  {createProjectMutation.isPending ? "Ekleniyor..." : "Projeyi Oluştur"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* BİRİM DÜZENLEME MODALI */}
      {isEditUnitModalOpen && editingUnit && (
        <div className="settings-modal-overlay">
          <div className="settings-modal">
            <div className="settings-modal-header">
              <h3>Birimi Düzenle</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => {
                  setIsEditUnitModalOpen(false);
                  setEditingUnit(null);
                }}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleUpdateUnit} className="settings-modal-form">
              <div className="form-group">
                <label>Birim / Takım Adı *</label>
                <input
                  type="text"
                  placeholder="Örn: Telemetri, Aerodinamik"
                  required
                  value={editUnitName}
                  onChange={(e) => setEditUnitName(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Kısa Kod</label>
                <input
                  type="text"
                  placeholder="Örn: TLM"
                  value={editUnitCode}
                  onChange={(e) => setEditUnitCode(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Üst Birim (Hiyerarşi)</label>
                <select
                  value={editUnitParent}
                  onChange={(e) => setEditUnitParent(e.target.value)}
                >
                  <option value="">KÖK BİRİM (Ana Departman)</option>
                  {units
                    .filter((u) => u.id !== editingUnit.id)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="form-group">
                <label>Renk</label>
                <div className="color-palette">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-preset-btn ${editUnitColor === c ? "selected" : ""}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setEditUnitColor(c)}
                    />
                  ))}
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={() => {
                    setIsEditUnitModalOpen(false);
                    setEditingUnit(null);
                  }}
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="btn-submit"
                  disabled={updateUnitMutation.isPending}
                >
                  {updateUnitMutation.isPending ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PROJE DÜZENLEME MODALI */}
      {isEditProjectModalOpen && editingProject && (
        <div className="settings-modal-overlay">
          <div className="settings-modal">
            <div className="settings-modal-header">
              <h3>Projeyi Düzenle</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => {
                  setIsEditProjectModalOpen(false);
                  setEditingProject(null);
                }}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleUpdateProject} className="settings-modal-form">
              <div className="form-group">
                <label>Proje Adı *</label>
                <input
                  type="text"
                  placeholder="Örn: 2026 Rollout, SES Şasi Raporu"
                  required
                  value={editProjectName}
                  onChange={(e) => setEditProjectName(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Açıklama</label>
                <textarea
                  placeholder="Proje hakkında kısa bilgi..."
                  rows={3}
                  value={editProjectDescription}
                  onChange={(e) => setEditProjectDescription(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Renk</label>
                <div className="color-palette">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-preset-btn ${editProjectColor === c ? "selected" : ""}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setEditProjectColor(c)}
                    />
                  ))}
                </div>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={() => {
                    setIsEditProjectModalOpen(false);
                    setEditingProject(null);
                  }}
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="btn-submit"
                  disabled={updateProjectMutation.isPending}
                >
                  {updateProjectMutation.isPending ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* KAPTANLIK DEVRİ MODALI */}
      {isTransferModalOpen && (
        <div className="settings-modal-overlay">
          <div className="settings-modal">
            <div className="settings-modal-header">
              <h3>Kaptanlığı Devret</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setIsTransferModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleTransferCaptain} className="settings-modal-form">
              <div className="transfer-warning-box">
                <Crown size={18} color="#f59e0b" />
                <p>
                  Seçtiğiniz üye yeni <strong>Kaptan</strong> olarak tam organizasyon ve birim yönetimine sahip olacak;
                  sizin rolünüz ise aşağıda seçtiğiniz role güncellenecektir.
                </p>
              </div>
              <div className="form-group">
                <label>Yeni Kaptan Seç *</label>
                <select
                  required
                  value={transferTargetId}
                  onChange={(e) => setTransferTargetId(e.target.value)}
                >
                  {captainCandidates.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {`${candidate.first_name} ${candidate.last_name}`.trim() || candidate.username} (
                      {candidate.unit_name || "Birim yok"} · {getRoleLabel(candidate.role)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Devir Sonrası Kendi Rolünüz</label>
                <select
                  value={transferDemoteRole}
                  onChange={(e) =>
                    setTransferDemoteRole(e.target.value as "department_lead" | "lead" | "member")
                  }
                >
                  <option value="department_lead">
                    Departman Kaptanı (Kendi birimini yönetir + diğer birimlere yorum yapar)
                  </option>
                  <option value="lead">Birim Kaptanı (Kendi alt birimini yönetir)</option>
                  <option value="member">Üye</option>
                </select>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={() => setIsTransferModalOpen(false)}
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="btn-submit"
                  disabled={!transferTargetId || transferCaptainMutation.isPending}
                >
                  {transferCaptainMutation.isPending ? "Devrediliyor..." : "Kaptanlığı Devret"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BİRİM SİLME MODALI */}
      {deletingUnit && (() => {
        const taskTotal = deletingUnit.total_task_count ?? deletingUnit.task_count ?? 0;
        const childTotal =
          deletingUnit.child_unit_count ??
          units.filter((item) => item.parent === deletingUnit.id).length;
        const memberTotal = deletingUnit.member_count ?? 0;
        const hasContents = taskTotal > 0 || childTotal > 0;
        const transferCandidates = getTransferCandidates(deletingUnit);

        return (
          <div className="settings-modal-overlay">
            <div className="settings-modal">
              <div className="settings-modal-header">
                <h3>Birimi Sil — {deletingUnit.name}</h3>
                <button
                  type="button"
                  className="close-btn"
                  onClick={() => {
                    setDeletingUnit(null);
                    setDeleteModalError(null);
                  }}
                >
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleConfirmDeleteUnit} className="settings-modal-form">
                {hasContents ? (
                  <>
                    <div className="transfer-warning-box">
                      <AlertCircle size={18} color="#f59e0b" />
                      <p>
                        <strong>{deletingUnit.name}</strong> birimi boş değil: içinde{" "}
                        <strong>{taskTotal} görev</strong>
                        {childTotal > 0 && (
                          <>
                            {" "}ve <strong>{childTotal} alt birim</strong>
                          </>
                        )}
                        {memberTotal > 0 && <> ({memberTotal} üye)</>} bulunuyor. Silmeden önce içeriğe ne yapılacağını seçin:
                      </p>
                    </div>

                    <div className="unit-delete-options">
                      <div
                        className={`unit-delete-option ${deleteMode === "transfer" ? "selected" : ""}`}
                        onClick={() => {
                          if (transferCandidates.length > 0) setDeleteMode("transfer");
                        }}
                      >
                        <div className="unit-delete-option-header">
                          <input
                            type="radio"
                            name="unit-delete-mode"
                            checked={deleteMode === "transfer"}
                            disabled={transferCandidates.length === 0}
                            onChange={() => setDeleteMode("transfer")}
                          />
                          <ArrowRightLeft size={15} />
                          <span>Üst / başka birime taşı ve sil (Önerilen)</span>
                        </div>
                        <p className="unit-delete-option-desc">
                          {transferCandidates.length > 0
                            ? "Tüm görevler (bitmiş görevler dahil), alt birimler ve üyeler seçilen birime aktarılır; ardından bu birim silinir."
                            : "Taşıma yapılabilecek başka bir birim bulunmuyor."}
                        </p>
                        {transferCandidates.length > 0 && deleteMode === "transfer" && (
                          <select
                            className="unit-delete-select"
                            value={deleteTransferTargetId}
                            onChange={(e) => setDeleteTransferTargetId(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {transferCandidates.map((candidate) => (
                              <option key={candidate.id} value={candidate.id}>
                                {candidate.name}
                                {candidate.id === deletingUnit.parent ? " (Üst Birim)" : ""}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div
                        className={`unit-delete-option unit-delete-option-danger ${
                          deleteMode === "force" ? "selected" : ""
                        }`}
                        onClick={() => setDeleteMode("force")}
                      >
                        <div className="unit-delete-option-header">
                          <input
                            type="radio"
                            name="unit-delete-mode"
                            checked={deleteMode === "force"}
                            onChange={() => setDeleteMode("force")}
                          />
                          <Trash2 size={15} color="#ef4444" />
                          <span>İçindeki her şeyle birlikte kalıcı sil</span>
                        </div>
                        <p className="unit-delete-option-desc">
                          Dikkat: Bu birime (ve varsa alt birimlerine) ait{" "}
                          <strong>{taskTotal} görev</strong>
                          {childTotal > 0 ? ` ile ${childTotal} alt birim` : ""} kalıcı olarak silinir.
                          Üyelerin hesapları silinmez, yalnızca birim atamaları kaldırılır.
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="transfer-warning-box">
                    <AlertCircle size={18} color="#f59e0b" />
                    <p>
                      <strong>{deletingUnit.name}</strong> birimini kalıcı olarak silmek istediğinize
                      emin misiniz?
                      {memberTotal > 0 && (
                        <> Bu birimde kayıtlı <strong>{memberTotal} üye</strong>nin birim ataması kaldırılacaktır.</>
                      )}
                    </p>
                  </div>
                )}

                {deleteModalError && (
                  <div className="settings-alert settings-alert-error">
                    <AlertCircle size={17} />
                    <span>{deleteModalError}</span>
                  </div>
                )}

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-cancel"
                    onClick={() => {
                      setDeletingUnit(null);
                      setDeleteModalError(null);
                    }}
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    className={!hasContents || deleteMode === "force" ? "btn-danger" : "btn-submit"}
                    disabled={
                      deleteUnitMutation.isPending ||
                      (hasContents && deleteMode === "transfer" && !deleteTransferTargetId)
                    }
                  >
                    {deleteUnitMutation.isPending
                      ? "İşleniyor..."
                      : !hasContents
                        ? "Birimi Sil"
                        : deleteMode === "transfer"
                          ? "Taşı ve Birimi Sil"
                          : "Hepsini Kalıcı Sil"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
