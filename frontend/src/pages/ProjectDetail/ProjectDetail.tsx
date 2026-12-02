
import { useEffect, useState } from "react";

import {
  ArrowLeft,
  LayoutDashboard,
  CheckSquare,
  Flag,
  FolderOpen,
  BookOpen,
  CalendarDays,
  ChartNoAxesGantt,
  Lock,
  MessageCircle,
  Settings,
} from "lucide-react";

import {
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

import { useQuery } from "@tanstack/react-query";

import { authApi } from "../../api/auth";
import { tasksApi } from "../../api/tasks";
import { metadataApi } from "../../api/metadata";
import { getPermissions } from "../../utils/permissions";
import type { Task } from "../../types/task";

import ProjectDashboardTab from "./tabs/ProjectDashboardTab";
import ProjectTasksTab from "./tabs/ProjectTasksTab";
import ProjectMilestonesTab from "./tabs/ProjectMilestonesTab";
import ProjectFilesTab from "./tabs/ProjectFilesTab";
import ProjectWikiTab from "./tabs/ProjectWikiTab";
import ProjectCalendarTab from "./tabs/ProjectCalendarTab";
import ProjectMonthlyCalendarTab from "./tabs/ProjectMonthlyCalendarTab";
import ProjectSettingsTab from "./tabs/ProjectSettingsTab";

import "./ProjectDetail.css";

export default function ProjectDetail() {
  const navigate = useNavigate();
  const { projectId } = useParams<{ projectId: string }>();

  const unitId = Number(projectId);

  const [activeTab, setActiveTab] = useState("tasks");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [searchParams] = useSearchParams();
  const taskParam = searchParams.get("task");

  useEffect(() => {
    if (taskParam) {
      setActiveTab("tasks");
    }
  }, [taskParam]);

  const { data: currentUser } = useQuery({
    queryKey: ["me"],
    queryFn: () => authApi.getMe(),
  });

  const permissions = getPermissions(currentUser ?? null);
  const isEditableDepartment =
    permissions.role === "member"
      ? permissions.canAccessUnit(unitId)
      : permissions.canWriteUnit(unitId);
  const isReadOnlyDepartment = !isEditableDepartment;
  const canCommentDepartment = permissions.canCommentUnit(unitId);

  const {
    data: apiUnits = [],
    isLoading: isProjectsLoading,
  } = useQuery({
    queryKey: ["units", "all"],
    queryFn: () => metadataApi.getUnits("all"),
  });

  const {
    data: fetchedTasks,
    isLoading: isTasksLoading,
  } = useQuery({
    queryKey: ["tasks", { unit: unitId }],
    queryFn: () => tasksApi.getTasks({ unit: unitId }),
    enabled: !!projectId,
  });

  useEffect(() => {
    setTasks(fetchedTasks ?? []);
  }, [fetchedTasks]);

  const rawProject = apiUnits.find((unit) => unit.id === unitId);

  if (isProjectsLoading || isTasksLoading) {
    return (
      <section className="project-detail-page">
        <div
          style={{
            padding: "40px",
            color: "var(--text-secondary)",
          }}
        >
          Proje yükleniyor...
        </div>
      </section>
    );
  }

  if (!rawProject) {
    return (
      <section className="project-detail-page">
        <div
          style={{
            padding: "40px",
            color: "var(--text-secondary)",
          }}
        >
          Birim bulunamadı.
        </div>
      </section>
    );
  }

  const project = {
    id: rawProject.id,
    name: rawProject.name,
    description:
      rawProject.description ||
      "Açıklama belirtilmemiş.",
    members:
      "unit_members" in rawProject
        ? rawProject.unit_members || []
        : [],
  };

  return (
    <section className="project-detail-page">
      <div className="project-detail-topbar">
        <button
          type="button"
          className="back-button"
          onClick={() => navigate("/projects")}
        >
          <ArrowLeft size={17} />
          Projelere dön
        </button>

        <div className="project-detail-header-compact">
          <div className="project-title-wrapper">
            <div className="project-avatar-placeholder">
              {project.name.substring(0, 2).toUpperCase()}
            </div>

            <div>
              <h2>{project.name}</h2>
              <div className="project-label-row">
                <span className="project-label">
                  BİRİM / DEPARTMAN
                </span>
                {isReadOnlyDepartment && (
                  <span
                    className={`project-readonly-badge ${
                      canCommentDepartment ? "commentable" : ""
                    }`}
                  >
                    {canCommentDepartment ? (
                      <MessageCircle size={11} />
                    ) : (
                      <Lock size={11} />
                    )}
                    {canCommentDepartment
                      ? "Salt Okunur · Yorum Yetkili"
                      : "Salt Okunur Görünüm"}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="project-tabs-navigation">
        <button
          type="button"
          className={`tab-btn ${
            activeTab === "dashboard" ? "active" : ""
          }`}
          onClick={() => setActiveTab("dashboard")}
        >
          <LayoutDashboard size={16} />
          Genel Bakış
        </button>

        <button
          type="button"
          className={`tab-btn ${
            activeTab === "tasks" ? "active" : ""
          }`}
          onClick={() => setActiveTab("tasks")}
        >
          <CheckSquare size={16} />
          Görevler
        </button>

        <button
          type="button"
          className={`tab-btn ${
            activeTab === "milestones" ? "active" : ""
          }`}
          onClick={() => setActiveTab("milestones")}
        >
          <Flag size={16} />
          Hedefler
        </button>

        <button
          type="button"
          className={`tab-btn ${
            activeTab === "files" ? "active" : ""
          }`}
          onClick={() => setActiveTab("files")}
        >
          <FolderOpen size={16} />
          Dosyalar
        </button>

        <button
          type="button"
          className={`tab-btn ${
            activeTab === "wiki" ? "active" : ""
          }`}
          onClick={() => setActiveTab("wiki")}
        >
          <BookOpen size={16} />
          Wiki
        </button>

        <button
          type="button"
          className={`tab-btn ${
            activeTab === "gantt" ? "active" : ""
          }`}
          onClick={() => setActiveTab("gantt")}
        >
          <ChartNoAxesGantt size={16} />
          Gantt
        </button>

        <button
          type="button"
          className={`tab-btn ${
            activeTab === "calendar" ? "active" : ""
          }`}
          onClick={() => setActiveTab("calendar")}
        >
          <CalendarDays size={16} />
          Takvim
        </button>

        <button
          type="button"
          className={`tab-btn ${
            activeTab === "settings" ? "active" : ""
          }`}
          onClick={() => setActiveTab("settings")}
        >
          <Settings size={16} />
          Ayarlar
        </button>
      </div>

      <div className="project-tab-content-area">
        {activeTab === "dashboard" && (
          <ProjectDashboardTab
            project={project}
            tasks={tasks}
          />
        )}

        {activeTab === "tasks" && (
          <ProjectTasksTab
            projectId={unitId}
            project={project}
            tasks={tasks}
            setTasks={setTasks}
          />
        )}

        {activeTab === "milestones" && (
          <ProjectMilestonesTab />
        )}

        {activeTab === "files" && (
          <ProjectFilesTab />
        )}

        {activeTab === "wiki" && (
          <ProjectWikiTab />
        )}

        {activeTab === "gantt" && (
          <ProjectCalendarTab
            project={project}
            tasks={tasks}
            readOnly={isReadOnlyDepartment}
          />
        )}

        {activeTab === "calendar" && (
          <ProjectMonthlyCalendarTab
            project={project}
            tasks={tasks}
            readOnly={isReadOnlyDepartment}
          />
        )}

        {activeTab === "settings" && (
          <ProjectSettingsTab project={project} />
        )}
      </div>
    </section>
  );
}
