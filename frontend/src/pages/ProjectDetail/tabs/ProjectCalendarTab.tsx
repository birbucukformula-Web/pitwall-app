import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import TaskDrawer from "../../../components/TaskDrawer/TaskDrawer";

import type { Task, TaskStatus } from "../../../types/task";

import "./ProjectCalendarTab.css";

interface Props {
  project: { name: string };
  tasks: Task[];
  readOnly?: boolean;
}

type TimelineTask = Task & {
  start: Date;
  end: Date;
};

type HoveredTooltip = {
  task: TimelineTask;
  left: number;
  top: number;
  placeBelow: boolean;
};

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "Yapılacak",
  in_progress: "Devam Ediyor",
  review: "İncelemede",
  done: "Tamamlandı",
};

const PRIORITY_LABELS: Record<string, string> = {
  low: "Düşük",
  medium: "Orta",
  high: "Yüksek",
};

const MOBILE_DAY_COUNT = 7;

function normalizeDate(date: Date): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );
}

function getMonthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function parseDate(value: string): Date {
  const datePart = value.slice(0, 10);

  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    const [year, month, day] = datePart.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  return normalizeDate(new Date(value));
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return normalizeDate(next);
}

function isSameDay(first: Date, second: Date): boolean {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "short",
  }).format(date);
}

function formatMonth(date: Date): string {
  return new Intl.DateTimeFormat("tr-TR", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function getStatusLabel(status: TaskStatus): string {
  return STATUS_LABELS[status] ?? status;
}

function getPriorityLabel(
  priority: Task["priority"]
): string {
  return (
    PRIORITY_LABELS[String(priority)] ??
    "Belirtilmemiş"
  );
}

export default function ProjectCalendarTab({
  project,
  tasks,
  readOnly = false,
}: Props) {
  const today = useMemo(
    () => normalizeDate(new Date()),
    []
  );

  const [selectedTaskId, setSelectedTaskId] =
    useState<number | null>(null);

  const [hoveredTooltip, setHoveredTooltip] =
    useState<HoveredTooltip | null>(null);

  const [desktopMonthSelection, setDesktopMonthSelection] = useState<{
    projectName: string;
    month: Date;
  } | null>(null);

  const [mobileSelection, setMobileSelection] = useState<{
    projectName: string;
    startDate: Date;
  } | null>(null);

  const selectedTask =
    tasks.find((task) => task.id === selectedTaskId) ??
    null;

  const timelineTasks = useMemo<TimelineTask[]>(() => {
    return tasks
      .filter((task) => Boolean(task.start_date || task.due_date))
      .map((task) => {
        const parsedStart = task.start_date
          ? parseDate(String(task.start_date))
          : null;
        const parsedEnd = task.due_date
          ? parseDate(String(task.due_date))
          : null;

        const start = parsedStart ?? parsedEnd ?? today;
        const rawEnd = parsedEnd ?? parsedStart ?? today;
        const end = rawEnd < start ? start : rawEnd;

        return {
          ...task,
          start,
          end,
        };
      })
      .filter(
        (task) =>
          !Number.isNaN(task.start.getTime()) &&
          !Number.isNaN(task.end.getTime())
      )
      .sort(
        (a, b) =>
          a.start.getTime() - b.start.getTime() || a.id - b.id
      );
  }, [tasks, today]);

  /*
   * DESKTOP GANTT
   */

  const defaultDesktopMonth = useMemo(() => {
    const currentMonthStart = getMonthStart(today);
    const currentMonthEnd = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0
    );
    const hasTaskThisMonth = timelineTasks.some(
      (task) =>
        task.end >= currentMonthStart &&
        task.start <= currentMonthEnd
    );
    if (hasTaskThisMonth || timelineTasks.length === 0) {
      return currentMonthStart;
    }
    return getMonthStart(timelineTasks[0].start);
  }, [timelineTasks, today]);

  const activeDesktopMonth =
    desktopMonthSelection?.projectName === project.name
      ? desktopMonthSelection.month
      : defaultDesktopMonth;

  const year = activeDesktopMonth.getFullYear();
  const month = activeDesktopMonth.getMonth();

  const daysInMonth = new Date(
    year,
    month + 1,
    0
  ).getDate();

  const monthName = formatMonth(
    new Date(year, month, 1)
  );

  const days = Array.from(
    { length: daysInMonth },
    (_, index) => index + 1
  );

  const isCurrentMonth =
    today.getFullYear() === year &&
    today.getMonth() === month;

  const todayDay = isCurrentMonth
    ? today.getDate()
    : null;

  const monthStart = new Date(
    year,
    month,
    1
  );

  const monthEnd = new Date(
    year,
    month,
    daysInMonth
  );

  function getDayInfo(day: number) {
    const date = new Date(year, month, day);
    const dayOfWeek = date.getDay();

    return {
      isWeekend:
        dayOfWeek === 0 || dayOfWeek === 6,
      isMonday: dayOfWeek === 1,
    };
  }

  function getTaskPosition(task: TimelineTask) {
    const visibleStart =
      task.start < monthStart
        ? monthStart
        : task.start;

    const visibleEnd =
      task.end > monthEnd
        ? monthEnd
        : task.end;

    const startDay = visibleStart.getDate();
    const endDay = visibleEnd.getDate();

    const leftPercent = ((startDay - 1) / daysInMonth) * 100;
    const widthPercent =
      (Math.max(endDay - startDay + 1, 1) / daysInMonth) * 100;

    return {
      left: `calc(${leftPercent}% + 2px)`,
      width: `calc(${widthPercent}% - 4px)`,
    };
  }

  const visibleTasks = timelineTasks.filter(
    (task) =>
      task.end >= monthStart &&
      task.start <= monthEnd
  );

  function previousDesktopMonth() {
    setHoveredTooltip(null);
    setDesktopMonthSelection({
      projectName: project.name,
      month: addMonths(activeDesktopMonth, -1),
    });
  }

  function nextDesktopMonth() {
    setHoveredTooltip(null);
    setDesktopMonthSelection({
      projectName: project.name,
      month: addMonths(activeDesktopMonth, 1),
    });
  }

  function goToCurrentDesktopMonth() {
    setHoveredTooltip(null);
    setDesktopMonthSelection({
      projectName: project.name,
      month: getMonthStart(today),
    });
  }

  /*
   * MOBILE GANTT
   */

  const defaultMobileStart = useMemo(() => {
    const todayWindowEnd = addDays(today, MOBILE_DAY_COUNT - 1);
    const hasTaskNearToday = timelineTasks.some(
      (task) =>
        task.end >= today && task.start <= todayWindowEnd
    );
    if (hasTaskNearToday || timelineTasks.length === 0) {
      return today;
    }
    return normalizeDate(timelineTasks[0].start);
  }, [timelineTasks, today]);

  const mobileStartDate =
    mobileSelection?.projectName === project.name
      ? mobileSelection.startDate
      : defaultMobileStart;

  const mobileDays = useMemo(
    () =>
      Array.from(
        { length: MOBILE_DAY_COUNT },
        (_, index) =>
          addDays(mobileStartDate, index)
      ),
    [mobileStartDate]
  );

  const mobileEndDate =
    mobileDays[mobileDays.length - 1] ??
    mobileStartDate;

  const mobileVisibleTasks =
    timelineTasks.filter(
      (task) =>
        task.end >= mobileStartDate &&
        task.start <= mobileEndDate
    );

  const mobileMonthName =
    formatMonth(mobileStartDate);

  function previousMobileWindow() {
    setMobileSelection({
      projectName: project.name,
      startDate: addDays(mobileStartDate, -MOBILE_DAY_COUNT),
    });
  }

  function nextMobileWindow() {
    setMobileSelection({
      projectName: project.name,
      startDate: addDays(mobileStartDate, MOBILE_DAY_COUNT),
    });
  }

  function goToCurrentMobileWindow() {
    setMobileSelection({
      projectName: project.name,
      startDate: today,
    });
  }

  function showBarTooltip(
    task: TimelineTask,
    target: HTMLElement
  ) {
    const rect = target.getBoundingClientRect();
    const halfWidth = 120;
    const viewportWidth =
      typeof window !== "undefined" ? window.innerWidth : 1280;
    const rawCenter = rect.left + rect.width / 2;
    const clampedLeft = Math.min(
      Math.max(rawCenter, halfWidth + 12),
      viewportWidth - halfWidth - 12
    );
    const placeBelow = rect.top < 175;
    setHoveredTooltip({
      task,
      left: clampedLeft,
      top: placeBelow ? rect.bottom + 10 : rect.top - 10,
      placeBelow,
    });
  }

  function openTask(taskId: number) {
    setHoveredTooltip(null);
    setSelectedTaskId(taskId);
  }

  function closeTask() {
    setSelectedTaskId(null);
  }

  return (
    <div className="project-calendar-tab tab-pane active fade-in">
      <div className="project-calendar-header">
        <div>
          <h3>
            {project.name} Gantt Çizelgesi
          </h3>

          <p>
            Görevlerin başlangıç ve teslim
            tarihlerini zaman çizelgesinde
            görüntüle.
          </p>
        </div>
      </div>

      {/* DESKTOP GANTT */}

      <div className="gantt-desktop">
        <div className="gantt-card">
          <div className="gantt-toolbar">
            <div className="gantt-toolbar-left">
              <div className="gantt-month-nav">
                <button
                  type="button"
                  className="gantt-nav-btn"
                  onClick={previousDesktopMonth}
                  aria-label="Önceki ay"
                  title="Önceki ay"
                >
                  <ChevronLeft size={16} />
                </button>

                <button
                  type="button"
                  className="gantt-today-btn"
                  onClick={goToCurrentDesktopMonth}
                  disabled={isCurrentMonth}
                >
                  Bugün
                </button>

                <button
                  type="button"
                  className="gantt-nav-btn"
                  onClick={nextDesktopMonth}
                  aria-label="Sonraki ay"
                  title="Sonraki ay"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <span className="gantt-month">
                {monthName}
              </span>
            </div>

            <span className="gantt-task-count">
              Bu ay {visibleTasks.length} görev · Toplam {timelineTasks.length}
            </span>
          </div>

          {visibleTasks.length === 0 ? (
            <div className="gantt-empty">
              <CalendarDays size={30} />

              <strong>
                {monthName} için planlanmış görev bulunmuyor.
              </strong>

              <span>
                {timelineTasks.length > 0
                  ? "Diğer aylardaki görevleri görmek için üstteki oklarla aylar arasında geçiş yapabilirsin."
                  : "Başlangıç veya teslim tarihi girilmiş görevler burada zaman çizelgesinde görüntülenecek."}
              </span>
            </div>
          ) : (
            <div
              className="gantt-scroll"
              onScroll={() => setHoveredTooltip(null)}
            >
              <div className="gantt-table">
                <div className="gantt-head">
                  <div className="gantt-task-column gantt-task-column-head">
                    Görev
                  </div>

                  <div
                    className="gantt-days"
                    style={{
                      gridTemplateColumns:
                        `repeat(${daysInMonth}, minmax(30px, 1fr))`,
                    }}
                  >
                    {days.map((day) => {
                      const {
                        isWeekend,
                        isMonday,
                      } = getDayInfo(day);

                      return (
                        <div
                          key={day}
                          className={[
                            "gantt-day",
                            isWeekend
                              ? "weekend"
                              : "",
                            isMonday
                              ? "week-start"
                              : "",
                            todayDay === day
                              ? "today"
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <span className="gantt-day-number">
                            {day}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="gantt-body">
                  {visibleTasks.map((task) => {
                    const position =
                      getTaskPosition(task);

                    return (
                      <div
                        className="gantt-row"
                        key={task.id}
                      >
                        <div className="gantt-task-column">
                          <div
                            className={`gantt-status-dot ${task.status}`}
                          />

                          <div className="gantt-task-info">
                            <strong title={task.title}>
                              {task.title}
                            </strong>

                            <span>
                              {formatDate(task.start)}
                              {" – "}
                              {formatDate(task.end)}
                            </span>
                          </div>
                        </div>

                        <div
                          className="gantt-track"
                          style={{
                            gridTemplateColumns:
                              `repeat(${daysInMonth}, minmax(30px, 1fr))`,
                          }}
                        >
                          {days.map((day) => {
                            const {
                              isWeekend,
                              isMonday,
                            } = getDayInfo(day);

                            return (
                              <div
                                key={day}
                                className={[
                                  "gantt-grid-cell",
                                  isWeekend
                                    ? "weekend"
                                    : "",
                                  isMonday
                                    ? "week-start"
                                    : "",
                                  todayDay === day
                                    ? "today"
                                    : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                              />
                            );
                          })}

                          <button
                            type="button"
                            className={`gantt-bar ${task.status}`}
                            style={position}
                            onClick={() =>
                              openTask(task.id)
                            }
                            onMouseEnter={(event) =>
                              showBarTooltip(task, event.currentTarget)
                            }
                            onMouseLeave={() => setHoveredTooltip(null)}
                            onFocus={(event) =>
                              showBarTooltip(task, event.currentTarget)
                            }
                            onBlur={() => setHoveredTooltip(null)}
                            aria-label={`${task.title} görev detayını aç`}
                          >
                            <span className="gantt-bar-label">
                              {task.title}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="gantt-legend">
            {(
              Object.keys(
                STATUS_LABELS
              ) as TaskStatus[]
            ).map((status) => (
              <div
                className="gantt-legend-item"
                key={status}
              >
                <i
                  className={`gantt-legend-dot ${status}`}
                />

                <span>
                  {STATUS_LABELS[status]}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MOBILE GANTT */}

      <div className="mobile-gantt">
        <div className="mobile-schedule">
          <div className="mobile-schedule-top">
            <div className="mobile-schedule-title-row">
              <div>
                <div className="mobile-schedule-title">
                  {mobileMonthName}
                </div>

                <div className="mobile-schedule-subtitle">
                  {mobileVisibleTasks.length} görev
                  bu haftada
                </div>
              </div>

              <div className="mobile-schedule-actions">
                <button
                  type="button"
                  onClick={previousMobileWindow}
                  aria-label="Önceki hafta"
                >
                  <ChevronLeft size={18} />
                </button>

                <button
                  type="button"
                  className="mobile-schedule-today-btn"
                  onClick={goToCurrentMobileWindow}
                  disabled={isSameDay(mobileStartDate, today)}
                >
                  Bugün
                </button>

                <button
                  type="button"
                  onClick={nextMobileWindow}
                  aria-label="Sonraki hafta"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>

            <div className="mobile-schedule-week">
              {mobileDays.map((date) => (
                <div
                  key={`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`}
                  className={`mobile-schedule-day ${
                    isSameDay(date, today)
                      ? "today"
                      : ""
                  }`}
                >
                  <span className="mobile-schedule-day-name">
                    {new Intl.DateTimeFormat(
                      "tr-TR",
                      { weekday: "short" }
                    )
                      .format(date)
                      .replace(".", "")
                      .slice(0, 2)}
                  </span>

                  <strong className="mobile-schedule-day-number">
                    {date.getDate()}
                  </strong>
                </div>
              ))}
            </div>
          </div>

          <div className="mobile-schedule-timeline">
            {mobileVisibleTasks.length === 0 ? (
              <div className="mobile-schedule-empty">
                <CalendarDays size={24} />

                <span>
                  Bu hafta için planlanmış
                  görev bulunmuyor.
                </span>
              </div>
            ) : (
              mobileVisibleTasks.map(
                (task, index) => (
                  <div
                    className="mobile-schedule-slot"
                    key={task.id}
                  >
                    <div className="mobile-schedule-index">
                      {String(index + 1).padStart(
                        2,
                        "0"
                      )}
                    </div>

                    <div className="mobile-schedule-slot-content">
                      <button
                        type="button"
                        className={`mobile-schedule-task ${
                          task.status
                        } position-${
                          ["a", "b", "c", "d"][
                            index % 4
                          ]
                        }`}
                        onClick={() =>
                          openTask(task.id)
                        }
                        aria-label={`${task.title} görev detayını aç`}
                      >
                        <div className="mobile-schedule-task-main">
                          <span
                            className={`gantt-status-dot ${task.status}`}
                          />

                          <div>
                            <strong>
                              {task.title}
                            </strong>

                            <span>
                              {getStatusLabel(
                                task.status
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="mobile-schedule-task-date">
                          {formatDate(task.start)}
                          {" – "}
                          {formatDate(task.end)}
                        </div>
                      </button>
                    </div>
                  </div>
                )
              )
            )}
          </div>

          <div className="mobile-schedule-legend">
            {(
              Object.keys(
                STATUS_LABELS
              ) as TaskStatus[]
            ).map((status) => (
              <div
                className="mobile-schedule-legend-item"
                key={status}
              >
                <i
                  className={`mobile-schedule-legend-dot ${status}`}
                />

                <span>
                  {STATUS_LABELS[status]}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* FLOATING HOVER TOOLTIP (CLIPPING YOK) */}

      {hoveredTooltip && (
        <div
          className={`gantt-tooltip gantt-tooltip-floating ${
            hoveredTooltip.placeBelow ? "below" : "above"
          }`}
          style={{
            left: `${hoveredTooltip.left}px`,
            top: `${hoveredTooltip.top}px`,
          }}
          role="tooltip"
        >
          <div className="gantt-tooltip-header">
            <span
              className={`gantt-tooltip-dot ${hoveredTooltip.task.status}`}
            />

            <strong>
              {hoveredTooltip.task.title}
            </strong>
          </div>

          <span className="gantt-tooltip-status">
            {getStatusLabel(hoveredTooltip.task.status)}
          </span>

          <div className="gantt-tooltip-divider" />

          <div className="gantt-tooltip-row">
            <span>Tarih</span>

            <strong>
              {formatDate(hoveredTooltip.task.start)}
              {" – "}
              {formatDate(hoveredTooltip.task.end)}
            </strong>
          </div>

          <div className="gantt-tooltip-row">
            <span>Öncelik</span>

            <strong>
              {getPriorityLabel(hoveredTooltip.task.priority)}
            </strong>
          </div>
        </div>
      )}

      {/* ORİJİNAL SAĞDAN AÇILAN GÖREV PANELİ */}

      <TaskDrawer
        task={selectedTask}
        onClose={closeTask}
        readOnly={readOnly}
      />
    </div>
  );
}
