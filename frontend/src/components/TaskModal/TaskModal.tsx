import {
  useEffect,
  useRef,
  useState,
} from "react";

import { Plus, Trash2, X } from "lucide-react";

import type {
  Assignee,
  Subtask,
  Task,
} from "../../types/task";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { metadataApi } from "../../api/metadata";
import { tasksApi } from "../../api/tasks";
import AvatarContent from "../AvatarContent/AvatarContent";

import "./TaskModal.css";

const MIN_DATE = "2020-01-01";
const MAX_DATE = "2099-12-31";

function normalizeDateInput(raw: string): string {
  if (!raw) return "";
  const parts = raw.split("-");
  if (parts.length === 3 && parts[0].length > 4) {
    parts[0] = parts[0].slice(0, 4);
    return parts.join("-");
  }
  return raw;
}

type TaskModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (task: Task) => void;
  onUpdate?: (task: Task) => void;
  defaultStatus?: Task["status"];
  editingTask?: Task | null;
};

export default function TaskModal({
  isOpen,
  onClose,
  onCreate,
  onUpdate,
  defaultStatus = "todo",
  editingTask = null,
}: TaskModalProps) {

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => metadataApi.getProjects(),
  });

  const { data: units = [] } = useQuery({
    queryKey: ["units", "write"],
    queryFn: () => metadataApi.getUnits("write"),
  });

  const { data: members = [] } = useQuery({
    queryKey: ["members"],
    queryFn: () => metadataApi.getMembers(),
  });

  const { data: activities = [] } = useQuery({
    queryKey: ["activities", editingTask?.id],
    queryFn: () => editingTask ? tasksApi.getActivities(editingTask.id) : [],
    enabled: !!editingTask,
  });

  const queryClient = useQueryClient();
  const createActivityMutation = useMutation({
    mutationFn: (content: string) => tasksApi.createActivity(editingTask!.id, content),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activities", editingTask?.id] });
      setNewActivity("");
    }
  });

  // Convert eligible Members for selected unit to Assignees for the UI
  function canMemberAccessUnit(
    member: { role: string; accessible_unit_ids?: number[] | null },
    targetUnitId: number | null,
  ): boolean {
    if (!targetUnitId || member.role === "captain") {
      return true;
    }
    if (!Array.isArray(member.accessible_unit_ids)) {
      return true;
    }
    return member.accessible_unit_ids.includes(targetUnitId);
  }

  const [unitId, setUnitId] = useState("");
  const selectedUnitIdNum = unitId ? Number(unitId) : null;

  const teamMembers: Assignee[] = members
    .filter((member) => canMemberAccessUnit(member, selectedUnitIdNum))
    .map((m) => ({
      id: m.id,
      name: m.first_name ? `${m.first_name} ${m.last_name}` : m.email,
      initials: m.first_name ? `${m.first_name[0]}${m.last_name[0]}`.toUpperCase() : m.email[0].toUpperCase(),
      avatar: m.avatar || "",
    }));

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [newActivity, setNewActivity] = useState("");

  // We use string here, but will handle empty state.
  const [projectId, setProjectId] = useState("");

  const [priority, setPriority] =
    useState<Task["priority"]>("medium");

  const [startDate, setStartDate] =
    useState("");

  const [dueDate, setDueDate] =
    useState("");

  const [assignees, setAssignees] =
    useState<Assignee[]>([]);

  const [subtasks, setSubtasks] =
    useState<Subtask[]>([]);

  const [newSubtaskTitle, setNewSubtaskTitle] =
    useState("");

  const [
    showAssigneePicker,
    setShowAssigneePicker,
  ] = useState(false);

  const [
    assigneeSearch,
    setAssigneeSearch,
  ] = useState("");

  const assigneeSearchInputRef =
    useRef<HTMLInputElement | null>(null);

  function resetForm() {
    setTitle("");
    setDescription("");

    setProjectId(
      projects.length > 0 ? projects[0].id.toString() : "",
    );

    setUnitId(
      units.length > 0 ? units[0].id.toString() : "",
    );

    setPriority("medium");
    setStartDate("");
    setDueDate("");
    setAssignees([]);
    setSubtasks([]);
    setNewSubtaskTitle("");
    setShowAssigneePicker(false);
    setAssigneeSearch("");
  }

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (editingTask) {
      setTitle(
        editingTask.title,
      );

      setDescription(
        editingTask.description,
      );

      setProjectId(
        editingTask.project
          ? editingTask.project.id.toString()
          : "",
      );

      setUnitId(
        editingTask.unit
          ? editingTask.unit.id.toString()
          : "",
      );

      setPriority(
        editingTask.priority,
      );

      setStartDate(
        editingTask.start_date ?? "",
      );

      setDueDate(
        editingTask.due_date,
      );

      setAssignees(
        editingTask.assignees,
      );

      setSubtasks(
        editingTask.subtasks
          ? editingTask.subtasks.map((st) => ({ ...st }))
          : [],
      );
      setNewSubtaskTitle("");
      setShowAssigneePicker(false);
      setAssigneeSearch("");

      return;
    }

    resetForm();
  }, [isOpen, editingTask]);

  useEffect(() => {
    if (showAssigneePicker) {
      assigneeSearchInputRef.current?.focus();
    }
  }, [showAssigneePicker]);

  const filteredTeamMembers =
    teamMembers.filter((member) => {
      const search =
        assigneeSearch
          .trim()
          .toLocaleLowerCase("tr-TR");

      return (
        member.name
          .toLocaleLowerCase("tr-TR")
          .includes(search) ||
        member.initials
          .toLocaleLowerCase("tr-TR")
          .includes(search)
      );
    });

  if (!isOpen) {
    return null;
  }

  function toggleAssignee(
    member: Assignee,
  ) {
    setAssignees((previous) => {
      const isSelected =
        previous.some(
          (assignee) =>
            assignee.id === member.id,
        );

      if (isSelected) {
        return previous.filter(
          (assignee) =>
            assignee.id !== member.id,
        );
      }

      return [
        ...previous,
        member,
      ];
    });
    setAssigneeSearch("");
    setShowAssigneePicker(false);
  }

  function handleAddSubtask() {
    const cleaned = newSubtaskTitle.trim();
    if (!cleaned) return;
    setSubtasks((prev) => [
      ...prev,
      { title: cleaned, is_completed: false, order: prev.length },
    ]);
    setNewSubtaskTitle("");
  }

  function handleToggleSubtask(index: number) {
    setSubtasks((prev) =>
      prev.map((st, idx) =>
        idx === index ? { ...st, is_completed: !st.is_completed } : st,
      ),
    );
  }

  function handleRemoveSubtask(index: number) {
    setSubtasks((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      !title.trim() ||
      !dueDate
    ) {
      return;
    }

    const selectedProject =
      projects.find(
        (p: any) =>
          p.id.toString() ===
          projectId,
      ) ?? null;

    const selectedUnit =
      units.find(
        (u: any) =>
          u.id.toString() ===
          unitId,
      ) ?? null;

    if (
      editingTask &&
      onUpdate
    ) {
      const updatedTask: Task = {
        ...editingTask,

        title:
          title.trim(),

        description:
          description.trim(),

        project:
          selectedProject,

        unit:
          selectedUnit,

        priority,

        start_date:
          startDate || null,

        due_date:
          dueDate,

        assignees,

        subtasks: subtasks.map((st, index) => ({
          ...(st.id ? { id: st.id } : {}),
          title: st.title,
          is_completed: st.is_completed,
          order: index,
        })),
      };

      onUpdate(
        updatedTask,
      );

      resetForm();
      onClose();

      return;
    }

    const newTask: Task = {
      id: Date.now(),

      title:
        title.trim(),

      description:
        description.trim(),

      project:
        selectedProject,

      unit:
        selectedUnit,

      status:
        defaultStatus,

      priority,

      start_date:
        startDate || null,

      due_date:
        dueDate,

      order:
        Date.now(),

      assignees,

      subtasks: subtasks.map((st, index) => ({
        title: st.title,
        is_completed: st.is_completed,
        order: index,
      })),
    };

    onCreate(
      newTask,
    );

    resetForm();
    onClose();
  }

  return (
    <div
      className="task-modal-overlay"
      onClick={handleClose}
    >
      <div
        className="task-modal"
        onClick={(event) =>
          event.stopPropagation()
        }
      >
        <div className="task-modal-header">
          <div>
            <span>
              {editingTask
                ? "GÖREV DÜZENLE"
                : "YENİ GÖREV"}
            </span>

            <h2>
              {editingTask
                ? "Görevi düzenle"
                : "Görev oluştur"}
            </h2>
          </div>

          <button
            type="button"
            onClick={
              handleClose
            }
            aria-label="Kapat"
          >
            <X size={19} />
          </button>
        </div>

        <form
          className="task-modal-form"
          onSubmit={
            handleSubmit
          }
        >
          <label>
            Görev başlığı

            <input
              value={
                title
              }
              onChange={(
                event,
              ) =>
                setTitle(
                  event
                    .target
                    .value,
                )
              }
              placeholder="Örn. Login ekranını tamamla"
              autoFocus
            />
          </label>

          <label>
            Açıklama

            <textarea
              value={
                description
              }
              onChange={(
                event,
              ) =>
                setDescription(
                  event
                    .target
                    .value,
                )
              }
              placeholder="Görev detaylarını yaz..."
              rows={4}
            />
          </label>


          <div className="task-modal-grid">
            <label>
              Proje

              <select
                value={
                  projectId
                }
                onChange={(
                  event,
                ) =>
                  setProjectId(
                    event
                      .target
                      .value,
                  )
                }
              >
                {projects.map(
                  (
                    project: any,
                  ) => (
                    <option
                      key={
                        project.id
                      }
                      value={
                        project.id
                      }
                    >
                      {
                        project.name
                      }
                    </option>
                  ),
                )}
              </select>
            </label>

            <label>
              Birim

              <select
                value={
                  unitId
                }
                onChange={(
                  event,
                ) => {
                  const nextUnitId = event.target.value;
                  setUnitId(nextUnitId);
                  const nextUnitNum = nextUnitId ? Number(nextUnitId) : null;
                  if (nextUnitNum) {
                    setAssignees((previous) =>
                      previous.filter((assignee) => {
                        const member = members.find((m) => m.id === assignee.id);
                        return member ? canMemberAccessUnit(member, nextUnitNum) : true;
                      }),
                    );
                  }
                }}
              >
                {units.map(
                  (
                    unit: any,
                  ) => (
                    <option
                      key={
                        unit.id
                      }
                      value={
                        unit.id
                      }
                    >
                      {
                        unit.name
                      }
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>


          <div className="task-modal-grid">
            <label>
              Öncelik

              <select
                value={priority}
                onChange={(event) =>
                  setPriority(
                    event.target.value as Task["priority"],
                  )
                }
              >
                <option value="low">
                  Düşük Öncelik
                </option>

                <option value="medium">
                  Orta Öncelik
                </option>

                <option value="high">
                  Yüksek Öncelik
                </option>
              </select>
            </label>
          </div>

          <div className="task-modal-grid">
            <label>
              Başlangıç tarihi

              <input
                type="date"
                value={startDate}
                min={MIN_DATE}
                max={dueDate && dueDate <= MAX_DATE ? dueDate : MAX_DATE}
                onChange={(event) =>
                  setStartDate(normalizeDateInput(event.target.value))
                }
              />
            </label>

            <label>
              Teslim tarihi

              <input
                type="date"
                value={dueDate}
                min={startDate && startDate >= MIN_DATE ? startDate : MIN_DATE}
                max={MAX_DATE}
                onChange={(event) =>
                  setDueDate(normalizeDateInput(event.target.value))
                }
                onKeyDown={(event) => {
                  if (event.key.toLowerCase() === "b") {
                    event.preventDefault();
                    setDueDate(
                      new Date().toISOString().split("T")[0],
                    );
                  }
                }}
              />
            </label>
          </div>

          <div className="task-assignee-section">
            <span>
              Atanan kişiler
            </span>

            <div className="selected-assignees-row">
              {assignees.map(
                (
                  member,
                ) => (
                  <div
                    key={
                      member.id
                    }
                    className="selected-assignee"
                  >
                    <span>
                      <AvatarContent
                        avatar={member.avatar}
                        initials={member.initials}
                        alt={member.name}
                      />
                    </span>

                    <strong>
                      {
                        member.name
                      }
                    </strong>

                    <button
                      type="button"
                      onClick={() =>
                        toggleAssignee(
                          member,
                        )
                      }
                      aria-label={`${member.name} kişisini kaldır`}
                    >
                      ×
                    </button>
                  </div>
                ),
              )}

              <button
                type="button"
                className="assignee-add-button"
                onClick={() => {
                  setAssigneeSearch("");
                  setShowAssigneePicker((previous) => !previous);
                }}
                aria-label="Kişi ekle"
              >
                +
              </button>
            </div>

            {showAssigneePicker && (
              <div className="assignee-panel">
                <div className="assignee-panel-header">
                  <div>
                    <strong>
                      Kişi seç
                    </strong>

                    <span>
                      Göreve atanacak ekip
                      üyelerini seç.
                    </span>
                  </div>

                  <button
                    type="button"
                    className="assignee-panel-close"
                    onClick={() => {
                      setAssigneeSearch("");
                      setShowAssigneePicker(false);
                    }}
                  >
                    <X size={17} />
                  </button>
                </div>

                <div className="assignee-search">
                  <input
                    ref={assigneeSearchInputRef}
                    type="text"
                    value={
                      assigneeSearch
                    }
                    onChange={(
                      event,
                    ) =>
                      setAssigneeSearch(
                        event
                          .target
                          .value,
                      )
                    }
                    placeholder="Ekip üyesi ara..."
                  />
                </div>

                <div className="assignee-member-list">
                  {filteredTeamMembers.map(
                    (
                      member,
                    ) => {
                      const isSelected =
                        assignees.some(
                          (
                            assignee,
                          ) =>
                            assignee.id ===
                            member.id,
                        );

                      return (
                        <button
                          key={
                            member.id
                          }
                          type="button"
                          className={`assignee-member-row ${isSelected
                            ? "selected"
                            : ""
                            }`}
                          onClick={() =>
                            toggleAssignee(
                              member,
                            )
                          }
                        >
                          <span className="assignee-member-avatar">
                            <AvatarContent
                              avatar={member.avatar}
                              initials={member.initials}
                              alt={member.name}
                            />
                          </span>

                          <div className="assignee-member-info">
                            <strong>
                              {
                                member.name
                              }
                            </strong>

                            <span>
                              Ekip üyesi
                            </span>
                          </div>

                          <span
                            className={`assignee-member-check ${isSelected
                              ? "checked"
                              : ""
                              }`}
                          >
                            {isSelected
                              ? "✓"
                              : ""}
                          </span>
                        </button>
                      );
                    },
                  )}

                  {filteredTeamMembers.length ===
                    0 && (
                      <div className="assignee-empty">
                        Ekip üyesi bulunamadı.
                      </div>
                    )}
                </div>

                <div className="assignee-panel-footer">
                  <span>
                    {
                      assignees.length
                    }{" "}
                    kişi seçildi
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setAssigneeSearch("");
                      setShowAssigneePicker(false);
                    }}
                  >
                    Tamam
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="task-subtasks-section">
            <div className="task-subtasks-header">
              <span>Alt Görevler</span>
              {subtasks.length > 0 && (
                <small>
                  {subtasks.filter((st) => st.is_completed).length}/{subtasks.length} tamamlandı
                </small>
              )}
            </div>

            {subtasks.length > 0 && (
              <div className="task-subtasks-list">
                {subtasks.map((st, index) => (
                  <div
                    key={st.id ?? `new-${index}`}
                    className={`task-subtask-item ${st.is_completed ? "completed" : ""}`}
                  >
                    <label>
                      <input
                        type="checkbox"
                        checked={st.is_completed}
                        onChange={() => handleToggleSubtask(index)}
                      />
                      <span>{st.title}</span>
                    </label>
                    <button
                      type="button"
                      className="task-subtask-remove"
                      onClick={() => handleRemoveSubtask(index)}
                      aria-label={`${st.title} alt görevini sil`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="task-subtasks-add">
              <input
                type="text"
                placeholder="Alt görev ekle..."
                value={newSubtaskTitle}
                onChange={(event) => setNewSubtaskTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    handleAddSubtask();
                  }
                }}
              />
              <button
                type="button"
                className="task-subtasks-add-btn"
                onClick={handleAddSubtask}
                disabled={!newSubtaskTitle.trim()}
              >
                <Plus size={15} />
                Ekle
              </button>
            </div>
          </div>

          {editingTask && (
            <div className="task-activities-section" style={{ marginTop: "24px", borderTop: "1px solid var(--border-color)", paddingTop: "16px" }}>
              <h4 style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-color)", marginBottom: "12px" }}>Aktiviteler ve Yorumlar</h4>
              <div className="task-activities-list" style={{ maxHeight: "200px", overflowY: "auto", marginBottom: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
                {activities.map((act: any) => (
                  <div key={act.id} style={{ fontSize: "13px", display: "flex", gap: "8px" }}>
                    <div className="assignee-avatar" style={{ width: "24px", height: "24px", fontSize: "10px", flexShrink: 0, overflow: "hidden", borderRadius: "50%" }}>
                      <AvatarContent
                        avatar={act.user_info?.avatar}
                        initials={act.user_info?.initials ?? "?"}
                        alt={act.user_info?.name ?? "Kullanıcı"}
                      />
                    </div>
                    <div>
                      <div style={{ fontWeight: 500, color: "var(--text-color)" }}>
                        {act.user_info?.name} <span style={{ color: "var(--text-secondary)", fontWeight: 400, fontSize: "11px", marginLeft: "4px" }}>{new Date(act.created_at).toLocaleString('tr-TR')}</span>
                      </div>
                      <div style={{ color: act.activity_type === 'status_change' ? "var(--text-secondary)" : "var(--text-color)", fontStyle: act.activity_type === 'status_change' ? "italic" : "normal", marginTop: "2px" }}>
                        {act.content}
                      </div>
                    </div>
                  </div>
                ))}
                {activities.length === 0 && <div style={{ color: "var(--text-secondary)", fontSize: "13px" }}>Henüz bir hareket bulunmuyor.</div>}
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <input
                  type="text"
                  className="form-input"
                  style={{ flex: 1 }}
                  placeholder="Yorum yaz..."
                  value={newActivity}
                  onChange={(e) => setNewActivity(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newActivity.trim()) {
                      e.preventDefault();
                      createActivityMutation.mutate(newActivity);
                    }
                  }}
                />
                <button
                  type="button"
                  style={{ padding: "0 12px", background: "var(--primary-color)", color: "white", borderRadius: "6px", fontSize: "13px", fontWeight: 500, border: "none", cursor: "pointer" }}
                  disabled={!newActivity.trim()}
                  onClick={() => {
                    if (newActivity.trim()) createActivityMutation.mutate(newActivity);
                  }}
                >
                  Gönder
                </button>
              </div>
            </div>
          )}

          <div className="task-modal-footer">
            <button
              type="button"
              className="task-modal-cancel"
              onClick={
                handleClose
              }
            >
              Vazgeç
            </button>

            <button
              type="submit"
              className="task-modal-submit"
              disabled={
                !title.trim() ||
                !dueDate
              }
            >
              {editingTask
                ? "Değişiklikleri Kaydet"
                : "Görev Oluştur"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}