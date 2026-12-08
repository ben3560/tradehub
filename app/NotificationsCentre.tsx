
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type NotificationCategory =
  | "trade"
  | "bot"
  | "account"
  | "security"
  | "system";

type Notification = {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  is_read: boolean;
  metadata?: Record<string, unknown>;
  created_at: string;
};

type Filter = "all" | "unread" | NotificationCategory;

const categories: {
  value: Filter;
  label: string;
}[] = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
  { value: "trade", label: "Trades" },
  { value: "bot", label: "Bots" },
  { value: "account", label: "Accounts" },
  { value: "security", label: "Security" },
  { value: "system", label: "System" },
];

const categoryStyles: Record<
  NotificationCategory,
  { label: string; icon: string; color: string }
> = {
  trade: {
    label: "Trade",
    icon: "↗",
    color: "text-emerald-400 bg-emerald-400/10",
  },
  bot: {
    label: "Bot",
    icon: "⚙",
    color: "text-blue-400 bg-blue-400/10",
  },
  account: {
    label: "Account",
    icon: "◉",
    color: "text-purple-400 bg-purple-400/10",
  },
  security: {
    label: "Security",
    icon: "◆",
    color: "text-amber-400 bg-amber-400/10",
  },
  system: {
    label: "System",
    icon: "●",
    color: "text-slate-400 bg-slate-400/10",
  },
};

function formatDate(date: string) {
  const value = new Date(date);

  if (Number.isNaN(value.getTime())) {
    return "Unknown date";
  }

  return value.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getTimeAgo(date: string) {
  const timestamp = new Date(date).getTime();

  if (Number.isNaN(timestamp)) {
    return "";
  }

  const difference = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(difference / 60000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);

  if (days < 7) return `${days}d ago`;

  return formatDate(date);
}

export default function NotificationsCentre() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [actionId, setActionId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState("");

  const loadNotifications = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }

    try {
      const response = await fetch("/api/notifications?limit=100", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load notifications."
        );
      }

      setNotifications(result.notifications || []);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();

    const interval = window.setInterval(() => {
      loadNotifications(true);
    }, 30000);

    return () => window.clearInterval(interval);
  }, [loadNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    if (filter === "all") return notifications;

    if (filter === "unread") {
      return notifications.filter((item) => !item.is_read);
    }

    return notifications.filter(
      (item) => item.category === filter
    );
  }, [notifications, filter]);

  const markAsRead = async (
    notification: Notification,
    isRead: boolean
  ) => {
    setActionId(notification.id);
    setActionMessage("");

    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: notification.id,
          is_read: isRead,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update notification.");
      }

      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id
            ? { ...item, is_read: isRead }
            : item
        )
      );

      setActionMessage(
        isRead ? "Marked as read." : "Marked as unread."
      );
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : "Update failed."
      );
    } finally {
      setActionId(null);
    }
  };

  const markAllAsRead = async () => {
    if (unreadCount === 0) return;

    setActionId("all");
    setActionMessage("");

    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mark_all_read: true }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to mark notifications as read."
        );
      }

      setNotifications((current) =>
        current.map((item) => ({ ...item, is_read: true }))
      );

      setActionMessage("All notifications marked as read.");
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : "Update failed."
      );
    } finally {
      setActionId(null);
    }
  };

  const deleteNotification = async (id: string) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this notification?"
    );

    if (!confirmed) return;

    setActionId(id);
    setActionMessage("");

    try {
      const response = await fetch(
        `/api/notifications?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to delete notification."
        );
      }

      setNotifications((current) =>
        current.filter((item) => item.id !== id)
      );

      setActionMessage("Notification deleted.");
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : "Delete failed."
      );
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">
              Notifications Centre
            </h1>

            {unreadCount > 0 && (
              <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-400">
                {unreadCount} unread
              </span>
            )}
          </div>

          <p className="mt-2 text-sm text-slate-400">
            Stay updated on your trades, bots, account and platform activity.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => loadNotifications(true)}
            disabled={refreshing || loading}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/[0.08] disabled:opacity-50"
          >
            {refreshing ? "Refreshing..." : "↻ Refresh"}
          </button>

          <button
            onClick={markAllAsRead}
            disabled={unreadCount === 0 || actionId === "all"}
            className="rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {actionId === "all" ? "Updating..." : "Mark all as read"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#101827] p-5">
          <p className="text-sm text-slate-400">Total notifications</p>
          <p className="mt-3 text-3xl font-bold tabular-nums">
            {notifications.length}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-5">
          <p className="text-sm text-slate-400">Unread notifications</p>
          <p className="mt-3 text-3xl font-bold text-emerald-400 tabular-nums">
            {unreadCount}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#101827] p-5">
          <p className="text-sm text-slate-400">Read notifications</p>
          <p className="mt-3 text-3xl font-bold tabular-nums">
            {notifications.length - unreadCount}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {categories.map((category) => {
          const active = filter === category.value;

          return (
            <button
              key={category.value}
              onClick={() => setFilter(category.value)}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                active
                  ? "bg-emerald-400 text-slate-950"
                  : "border border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-white"
              }`}
            >
              {category.label}
            </button>
          );
        })}
      </div>

      {actionMessage && (
        <div
          role="status"
          className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-slate-300"
        >
          {actionMessage}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300">
          {error}
          <button
            onClick={() => loadNotifications()}
            className="ml-3 font-semibold underline"
          >
            Try again
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#101827]">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-semibold">Activity feed</h2>
            <p className="mt-1 text-xs text-slate-500">
              Your latest platform notifications
            </p>
          </div>

          <span className="text-xs text-slate-500">
            {filteredNotifications.length} shown
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">
            Loading your notifications...
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-4xl text-slate-600">♧</div>
            <h3 className="mt-4 font-semibold">You're all caught up</h3>
            <p className="mt-2 text-sm text-slate-500">
              {filter === "unread"
                ? "You have no unread notifications."
                : "There are no notifications in this category yet."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {filteredNotifications.map((notification) => {
              const style =
                categoryStyles[notification.category] ||
                categoryStyles.system;

              return (
                <div
                  key={notification.id}
                  className={`flex flex-col gap-4 p-5 transition hover:bg-white/[0.025] sm:flex-row sm:items-start ${
                    !notification.is_read
                      ? "bg-emerald-400/[0.025]"
                      : ""
                  }`}
                >
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg ${style.color}`}
                  >
                    {style.icon}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-white">
                        {notification.title}
                      </h3>

                      {!notification.is_read && (
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      )}

                      <span
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${style.color}`}
                      >
                        {style.label}
                      </span>
                    </div>

                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-400">
                      {notification.message}
                    </p>

                    <div
                      className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500"
                      title={formatDate(notification.created_at)}
                    >
                      <span>{getTimeAgo(notification.created_at)}</span>
                      <span>•</span>
                      <span>{formatDate(notification.created_at)}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                    <button
                      onClick={() =>
                        markAsRead(
                          notification,
                          !notification.is_read
                        )
                      }
                      disabled={actionId === notification.id}
                      className="rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/[0.08] disabled:opacity-50"
                    >
                      {notification.is_read
                        ? "Mark unread"
                        : "Mark read"}
                    </button>

                    <button
                      onClick={() =>
                        deleteNotification(notification.id)
                      }
                      disabled={actionId === notification.id}
                      className="rounded-lg border border-red-400/20 px-3 py-2 text-xs font-medium text-red-300 transition hover:bg-red-400/10 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="text-xs text-slate-500">
        Notifications are stored securely in your account. The activity feed
        refreshes automatically every 30 seconds.
      </p>
    </div>
  );
}
