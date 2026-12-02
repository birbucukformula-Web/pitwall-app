import {
  useEffect,
  useState,
} from "react";

import {
  CalendarDays,
  CheckCircle2,
  ListChecks,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  X,
} from "lucide-react";

import type { Subtask, Task } from "../../types/task";

import "./TaskDrawer.css";

type TaskDrawerProps = {
  task: Task | null;
  onClose: () => void;

  onEdit?: (task: Task) => void;
  onDelete?: (task: Task) => void;

  onToggleComplete?: (
    task: Task,
  ) => void;

  canUndoCompletion?: boolean;

  isStatusUpdating?: boolean;

  readOnly?: boolean;
};

import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import { tasksApi } from "../../api/tasks";
import { useAuth } from "../../contexts/AuthContext";
import { getPermissions } from "../../utils/permissions";
import AvatarContent from "../AvatarContent/AvatarContent";

export default function TaskDrawer({
  task,
  onClose,
  onEdit,
  onDelete,
  onToggleComplete,
  canUndoCompletion = false,
  isStatusUpdating = false,
  readOnly = false,
}: TaskDrawerProps) {
  const { user } = useAuth();
  const permissions = getPermissions(user);

  const currentUserInitials =
    user
      ? user.first_name
        ? `${user.first_name[0]}${user.last_name[0]}`.toUpperCase()
        : user.email[0].toUpperCase()
      : "?";

  const [newComment, setNewComment] =
    useState("");
  const [subtasks, setSubtasks] =
    useState<Subtask[]>(task?.subtasks ?? []);
  const [newSubtaskTitle, setNewSubtaskTitle] =
    useState("");

  const {
    data: activities = [],
  } = useQuery({
    queryKey: [
      "activities",
      task?.id,
    ],

    queryFn: () =>
      task
        ? tasksApi.getActivities(
            task.id,
          )
        : [],

    enabled: !!task,
  });

  const queryClient =
    useQueryClient();

  function syncTaskSubtasksInCache(taskId: number, nextSubtasks: Subtask[]) {
    queryClient.setQueriesData<Task[]>(
      { queryKey: ["tasks"] },
      (current) =>
        Array.isArray(current)
          ? current.map((item) =>
              item.id === taskId ? { ...item, subtasks: nextSubtasks } : item,
            )
          : current,
    );
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
  }

  const createSubtaskMutation = useMutation({
    mutationFn: (title: string) =>
      tasksApi.createSubtask(task!.id, title),
    onSuccess: (created) => {
      if (!task) return;
      const next = [...subtasks, created];
      setSubtasks(next);
      setNewSubtaskTitle("");
      syncTaskSubtasksInCache(task.id, next);
    },
  });

  const toggleSubtaskMutation = useMutation({
    mutationFn: ({
      subtaskId,
      is_completed,
    }: {
      subtaskId: number;
      is_completed: boolean;
    }) => tasksApi.updateSubtask(task!.id, subtaskId, { is_completed }),
    onSuccess: (updated) => {
      if (!task) return;
      const next = subtasks.map((st) =>
        st.id === updated.id ? updated : st,
      );
      setSubtasks(next);
      syncTaskSubtasksInCache(task.id, next);
    },
  });

  const deleteSubtaskMutation = useMutation({
    mutationFn: (subtaskId: number) =>
      tasksApi.deleteSubtask(task!.id, subtaskId),
    onSuccess: (_data, subtaskId) => {
      if (!task) return;
      const next = subtasks.filter((st) => st.id !== subtaskId);
      setSubtasks(next);
      syncTaskSubtasksInCache(task.id, next);
    },
  });

  const createActivityMutation =
    useMutation({
      mutationFn: (
        content: string,
      ) =>
        tasksApi.createActivity(
          task!.id,
          content,
        ),

      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: [
            "activities",
            task?.id,
          ],
        });

        setNewComment("");
      },
    });

  useEffect(() => {
    setNewComment("");
    setNewSubtaskTitle("");
    setSubtasks(task?.subtasks ?? []);
  }, [task]);

  if (!task) return null;

  const canWorkInTaskUnit =
    permissions.role === "member"
      ? task.unit
        ? permissions.canAccessUnit(task.unit.id)
        : false
      : task.unit
        ? permissions.canWriteUnit(task.unit.id)
        : user?.role === "captain";

  const isReadOnly =
    readOnly || !canWorkInTaskUnit;

  const canCommentTask = task.unit
    ? permissions.canCommentUnit(task.unit.id)
    : user?.role === "captain";

  const canManageSubtasks =
    !isReadOnly &&
    permissions.canEditTask &&
    (task.unit
      ? permissions.canWriteUnit(task.unit.id)
      : user?.role === "captain");

  const completedSubtaskCount = subtasks.filter(
    (st) => st.is_completed,
  ).length;

  function handleAddSubtask() {
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed || createSubtaskMutation.isPending) return;
    createSubtaskMutation.mutate(trimmed);
  }

  function handleAddComment() {
    const trimmedComment =
      newComment.trim();

    if (!trimmedComment) return;

    createActivityMutation.mutate(
      trimmedComment,
    );
  }

  function handleKeyDown(
    event: React.KeyboardEvent<HTMLTextAreaElement>,
  ) {
    if (
      event.key === "Enter" &&
      !event.shiftKey
    ) {
      event.preventDefault();

      handleAddComment();
    }
  }

  function formatDate(
    date: string,
  ) {
    return new Intl.DateTimeFormat(
      "tr-TR",
      {
        day: "numeric",
        month: "long",
        year: "numeric",
      },
    ).format(
      new Date(date),
    );
  }

  const showCompleteAction =
    !isReadOnly &&
    Boolean(onToggleComplete) &&
    (
      task.status !== "done" ||
      canUndoCompletion
    );

  return (
    <>
      <div
        className="drawer-overlay"
        onClick={onClose}
      />

      <aside className="task-drawer">
        {/* HEADER */}

        <div className="drawer-header">
          <div>
            <span className="drawer-project">
              {task.unit?.name ??
                "Birim yok"}{" "}
              -{" "}
            </span>

            <h2>
              {task.title}
            </h2>
          </div>

          <div className="drawer-header-actions">
            {!isReadOnly && onEdit && (
              <button
                type="button"
                className="drawer-edit"
                onClick={() =>
                  onEdit({ ...task, subtasks })
                }
              >
                <Pencil
                  size={15}
                />

                Düzenle
              </button>
            )}

            {!isReadOnly && onDelete && (
              <button
                type="button"
                className="drawer-delete"
                onClick={() =>
                  onDelete(task)
                }
              >
                <Trash2
                  size={15}
                />

                Sil
              </button>
            )}

            <button
              type="button"
              className="drawer-close"
              onClick={onClose}
              aria-label="Görev detayını kapat"
            >
              <X size={21} />
            </button>
          </div>
        </div>

        <div className="drawer-content">
          {/* TASK INFORMATION */}

          <section className="drawer-section task-information">
            <div className="info-row">
              <span>
                Proje
              </span>

              <strong>
                {task.project
                  ?.name ??
                  "Proje yok"}
              </strong>
            </div>

            <div className="info-row">
              <span>
                Durum
              </span>

              <strong className="status-badge">
                {task.status ===
                  "todo" &&
                  "Yapılacak"}

                {task.status ===
                  "in_progress" &&
                  "Devam Ediyor"}

                {task.status ===
                  "review" &&
                  "İncelemede"}

                {task.status ===
                  "done" &&
                  "Tamamlandı"}
              </strong>
            </div>

            {showCompleteAction && (
              <button
                type="button"
                className={`drawer-status-action ${
                  task.status ===
                  "done"
                    ? "undo"
                    : ""
                }`}
                disabled={
                  isStatusUpdating
                }
                onClick={() =>
                  onToggleComplete?.(
                    task,
                  )
                }
              >
                {task.status ===
                "done" ? (
                  <RotateCcw
                    size={15}
                  />
                ) : (
                  <CheckCircle2
                    size={15}
                  />
                )}

                {task.status ===
                "done"
                  ? "Tamamlanmayı geri al"
                  : "Tamamlandı olarak işaretle"}
              </button>
            )}

            <div className="info-row">
              <span>
                Öncelik
              </span>

              <strong>
                {task.priority ===
                "high"
                  ? "Yüksek"
                  : task.priority ===
                      "medium"
                    ? "Orta"
                    : "Normal"}
              </strong>
            </div>

            {task.start_date && (
              <div className="info-row">
                <span>
                  Başlangıç Tarihi
                </span>

                <strong className="date-value">
                  <CalendarDays
                    size={16}
                  />

                  {formatDate(
                    task.start_date,
                  )}
                </strong>
              </div>
            )}

            <div className="info-row">
              <span>
                Son Tarih
              </span>

              <strong className="date-value">
                <CalendarDays
                  size={16}
                />

                {formatDate(
                  task.due_date,
                )}
              </strong>
            </div>
          </section>

          {/* ASSIGNEES */}

          <section className="drawer-section">
            <div className="section-title">
              Atananlar
            </div>

            <div className="drawer-assignees">
              {task.assignees.map(
                (assignee) => (
                  <div
                    className="drawer-assignee-row"
                    key={
                      assignee.id
                    }
                  >
                    <div className="drawer-assignee">
                      <AvatarContent
                        avatar={assignee.avatar}
                        initials={assignee.initials}
                        alt={assignee.name}
                      />
                    </div>

                    <strong>
                      {
                        assignee.name
                      }
                    </strong>
                  </div>
                ),
              )}
            </div>
          </section>

          {/* DESCRIPTION */}

          <section className="drawer-section">
            <div className="section-title">
              Açıklama
            </div>

            <p className="task-description">
              {task.description}
            </p>
          </section>

          {/* SUBTASKS */}

          <section className="drawer-section drawer-subtasks-section">
            <div className="comments-heading">
              <div className="section-title">
                Alt Görevler
              </div>

              <span>
                <ListChecks size={15} />
                {completedSubtaskCount}/{subtasks.length}
              </span>
            </div>

            {subtasks.length > 0 && (
              <div className="drawer-subtasks-progress">
                <div
                  className="drawer-subtasks-progress-fill"
                  style={{
                    width: `${Math.round(
                      (completedSubtaskCount / subtasks.length) * 100,
                    )}%`,
                  }}
                />
              </div>
            )}

            {subtasks.length === 0 ? (
              <p className="drawer-subtasks-empty">
                Henüz alt görev eklenmemiş.
              </p>
            ) : (
              <div className="drawer-subtasks-list">
                {subtasks.map((st) => (
                  <div
                    key={st.id}
                    className={`drawer-subtask-row ${st.is_completed ? "completed" : ""}`}
                  >
                    <label>
                      <input
                        type="checkbox"
                        checked={st.is_completed}
                        disabled={isReadOnly || toggleSubtaskMutation.isPending}
                        onChange={() => {
                          if (isReadOnly || !st.id) return;
                          toggleSubtaskMutation.mutate({
                            subtaskId: st.id,
                            is_completed: !st.is_completed,
                          });
                        }}
                      />
                      <span>{st.title}</span>
                    </label>

                    {canManageSubtasks && st.id && (
                      <button
                        type="button"
                        className="drawer-subtask-delete"
                        onClick={() => deleteSubtaskMutation.mutate(st.id!)}
                        disabled={deleteSubtaskMutation.isPending}
                        aria-label={`${st.title} alt görevini sil`}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {canManageSubtasks && (
              <div className="drawer-subtask-add">
                <input
                  type="text"
                  placeholder="Yeni alt görev ekle..."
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
                  onClick={handleAddSubtask}
                  disabled={!newSubtaskTitle.trim() || createSubtaskMutation.isPending}
                  aria-label="Alt görev ekle"
                >
                  <Plus size={15} />
                </button>
              </div>
            )}
          </section>

          {/* COMMENTS */}

          <section className="drawer-section comments-section">
            <div className="comments-heading">
              <div className="section-title">
                Yorumlar
              </div>

              <span>
                <MessageCircle
                  size={15}
                />

                {activities.length}
              </span>
            </div>

            <div className="comment-list">
              {activities.map(
                (
                  activity: any,
                ) => (
                  <article
                    className="comment"
                    key={
                      activity.id
                    }
                  >
                    <div className="comment-avatar">
                      <AvatarContent
                        avatar={activity.user_info?.avatar}
                        initials={activity.user_info?.initials ?? "?"}
                        alt={activity.user_info?.name ?? "Kullanıcı"}
                      />
                    </div>

                    <div className="comment-body">
                      <div className="comment-meta">
                        <strong>
                          {
                            activity
                              .user_info
                              ?.name
                          }
                        </strong>

                        <span>
                          {new Date(
                            activity.created_at,
                          ).toLocaleString(
                            "tr-TR",
                            {
                              day: "numeric",
                              month: "long",
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                        </span>
                      </div>

                      <p
                        style={{
                          fontStyle:
                            activity.activity_type ===
                            "status_change"
                              ? "italic"
                              : "normal",

                          color:
                            activity.activity_type ===
                            "status_change"
                              ? "var(--text-muted)"
                              : "inherit",
                        }}
                      >
                        {
                          activity.content
                        }
                      </p>
                    </div>
                  </article>
                ),
              )}
            </div>
          </section>
        </div>

        {/* COMMENT COMPOSER */}

        {isReadOnly && (
          <div className={`drawer-readonly-note ${canCommentTask ? "comment-allowed" : ""}`}>
            {canCommentTask ? <MessageCircle size={14} /> : <Lock size={14} />}
            <span>
              {canCommentTask
                ? "Bu birimde görev düzenleyemezsiniz; ancak yorum yazabilirsiniz."
                : "Bu departmanda yalnızca salt okunur görüntüleme yetkiniz var."}
            </span>
          </div>
        )}

        {canCommentTask && (
          <div className="comment-composer">
            <div className="composer-avatar">
              <AvatarContent
                avatar={user?.avatar}
                initials={currentUserInitials}
                alt="Profil fotoğrafı"
              />
            </div>

            <div className="composer-input">
              <textarea
                value={
                  newComment
                }
                onChange={(
                  event,
                ) =>
                  setNewComment(
                    event.target
                      .value,
                  )
                }
                onKeyDown={
                  handleKeyDown
                }
                placeholder="Yorum yaz..."
                rows={2}
              />

              <button
                type="button"
                onClick={
                  handleAddComment
                }
                disabled={
                  !newComment.trim()
                }
                aria-label="Yorumu gönder"
              >
                <Send
                  size={17}
                />
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}