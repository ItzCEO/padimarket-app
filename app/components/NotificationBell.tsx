"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseClient } from "@/lib/supabase-client";

type Notification = {
  id: string;
  title: string;
  body: string | null;
  type: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
};

export default function NotificationBell() {
  const supabase = createSupabaseClient();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20);

    if (!error) {
      setNotifications((data ?? []) as Notification[]);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadNotifications();

    const timer = setInterval(loadNotifications, 10000);

    return () => clearInterval(timer);
  }, [loadNotifications]);

  const unreadCount = notifications.filter(
    (notification) => !notification.is_read
  ).length;

  async function markAllRead() {
    setNotifications((current) =>
      current.map((notification) => ({
        ...notification,
        is_read: true,
      }))
    );

    await fetch("/api/notifications/mark-all-read", {
      method: "POST",
    });

    await loadNotifications();
  }

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={() => setOpen((current) => !current)}
        style={{
          position: "relative",
          background: "transparent",
          border: 0,
          fontSize: 22,
          cursor: "pointer",
        }}
      >
        🔔

        {unreadCount > 0 && (
          <span
            style={{
              position: "absolute",
              top: -4,
              right: -4,
              background: "#ef4444",
              color: "white",
              borderRadius: 999,
              minWidth: 20,
              height: 20,
              display: "grid",
              placeItems: "center",
              fontSize: 11,
              fontWeight: 700,
              padding: "0 5px",
            }}
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            right: 0,
            top: 44,
            width: 340,
            maxHeight: 420,
            overflowY: "auto",
            background: "var(--pm-surface)",
            border: "1px solid var(--pm-border)",
            borderRadius: 14,
            boxShadow: "var(--pm-shadow)",
            zIndex: 100,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: 14,
              borderBottom: "1px solid var(--pm-border)",
            }}
          >
            <strong>Notifications</strong>

            <button
              onClick={markAllRead}
              disabled={unreadCount === 0}
              style={{
                border: 0,
                background: "transparent",
                color: "#0b9e77",
                fontWeight: 700,
                cursor: unreadCount === 0 ? "default" : "pointer",
              }}
            >
              Mark all read
            </button>
          </div>

          {loading && notifications.length === 0 && (
            <p style={{ padding: 16 }}>Loading notifications...</p>
          )}

          {notifications.length === 0 && !loading && (
            <p style={{ padding: 16 }}>No notifications yet.</p>
          )}

          {notifications.map((notification) => (
            <Link
              key={notification.id}
              href={notification.link || "/"}
              onClick={() => setOpen(false)}
              style={{
                display: "block",
                padding: 14,
                borderBottom: "1px solid var(--pm-border)",
                textDecoration: "none",
                color: "inherit",
                background: notification.is_read
                  ? "transparent"
                  : "rgba(11, 158, 119, 0.08)",
              }}
            >
              <strong>{notification.title}</strong>

              {notification.body && (
                <p style={{ margin: "4px 0 0", fontSize: 14 }}>
                  {notification.body}
                </p>
              )}

              <p style={{ margin: "4px 0 0", fontSize: 12, opacity: 0.7 }}>
                {new Date(notification.created_at).toLocaleString()}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}