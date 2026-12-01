import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { notificationsApi, resolveNotificationLink } from "../api/notifications";
import { useAuth } from "./AuthContext";

export type NotificationType =
  | "task_assigned"
  | "comment"
  | "due_date"
  | "task_updated"
  | "announcement";

export type NotificationItem = {
  id: number;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: string;
  isRead: boolean;
  link: string;
  taskId?: number;
  actor_name?: string | null;
};

type NotificationContextValue = {
  notifications: NotificationItem[];
  unreadNotifications: NotificationItem[];
  unreadCount: number;
  isLoading: boolean;
  markAsRead: (id: number) => void;
  markManyAsRead: (ids: number[]) => void;
  markAllAsRead: () => void;
  openNotification: (notification: NotificationItem) => string;
  refetch: () => void;
};

const NotificationContext =
  createContext<NotificationContextValue | null>(null);

export function NotificationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const { isAuthenticated, user } = useAuth();
  const notificationsQueryKey = ["notifications", user?.id] as const;

  const {
    data: notifications = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: notificationsQueryKey,
    queryFn: () => notificationsApi.getNotifications(),
    enabled: isAuthenticated,
    refetchInterval: 30000, // 30 saniyede bir arka planda kontrol et
    refetchOnWindowFocus: true,
  });

  const unreadNotifications = useMemo(
    () => notifications.filter((item) => !item.isRead),
    [notifications],
  );

  const markAsReadMutation = useMutation({
    mutationFn: (id: number) => notificationsApi.markAsRead(id),
    onMutate: async (id: number) => {
      await queryClient.cancelQueries({ queryKey: notificationsQueryKey });
      const previous = queryClient.getQueryData<NotificationItem[]>(notificationsQueryKey);
      if (previous) {
        queryClient.setQueryData<NotificationItem[]>(
          notificationsQueryKey,
          previous.map((n) => (n.id === id ? { ...n, isRead: true } : n))
        );
      }
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(notificationsQueryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: () => notificationsApi.markAllAsRead(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: notificationsQueryKey });
      const previous = queryClient.getQueryData<NotificationItem[]>(notificationsQueryKey);
      if (previous) {
        queryClient.setQueryData<NotificationItem[]>(
          notificationsQueryKey,
          previous.map((n) => ({ ...n, isRead: true }))
        );
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(notificationsQueryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  function markAsRead(id: number) {
    markAsReadMutation.mutate(id);
  }

  async function markManyAsRead(ids: number[]) {
    if (!ids || ids.length === 0) return;
    queryClient.setQueryData<NotificationItem[]>(notificationsQueryKey, (old) => {
      if (!old) return [];
      return old.map((n) => (ids.includes(n.id) ? { ...n, isRead: true } : n));
    });
    await Promise.allSettled(ids.map((id) => notificationsApi.markAsRead(id)));
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  }

  function markAllAsRead() {
    markAllAsReadMutation.mutate();
  }

  function openNotification(notification: NotificationItem): string {
    if (!notification.isRead) {
      markAsRead(notification.id);
    }
    if (notification.taskId) {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["activities", notification.taskId] });
    }
    return resolveNotificationLink(notification);
  }

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadNotifications,
        unreadCount: unreadNotifications.length,
        isLoading,
        markAsRead,
        markManyAsRead,
        markAllAsRead,
        openNotification,
        refetch,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error(
      "useNotifications must be used inside NotificationProvider",
    );
  }

  return context;
}

