"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabase-client";

type Notification = {
  id: string;
  title: string;
  body: string;
  type: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
};

export default function NotificationsPage() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadNotifications = async () => {
      try {
        const supabase = createSupabaseClient();

        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;

        if (!accessToken) {
          setLoading(false);
          return;
        }

        const response = await fetch("/api/notifications", {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });

        const data = await response.json();

        if (response.ok) {
          setNotifications(data.notifications || []);
        }
      } catch (error) {
        console.error("Could not load notifications:", error);
      } finally {
        setLoading(false);
      }
    };

    loadNotifications();
  }, []);

  const markAllAsRead = async () => {
    try {
      const supabase = createSupabaseClient();

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!accessToken) return;

      await fetch("/api/notifications", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      setNotifications((current) =>
        current.map((notification) => ({
          ...notification,
          is_read: true,
        }))
      );
    } catch (error) {
      console.error("Could not mark notifications as read:", error);
    }
  };

  return (
    <main className="pm">
      <div className="shell">
        <button
          onClick={() => router.back()}
          className="pill ghost"
          style={{
            marginBottom: 16,
          }}
        >
          ← Back
        </button>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <h1>Notifications</h1>

          <button onClick={markAllAsRead} className="pill ghost">
            Mark all as read
          </button>
        </div>

        {loading ? (
          <p>Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <div className="clay" style={{ padding: 20 }}>
            <p>No notifications yet.</p>
            <p style={{ color: "var(--pm-muted)", fontSize: 14 }}>
              When someone messages you or something important happens,
              it will appear here.
            </p>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {notifications.map((notification) => (
              <Link
                key={notification.id}
                href={notification.link || "/"}
                style={{ textDecoration: "none" }}
              >
                <div
                  className="clay"
                  style={{
                    padding: 16,
                    borderLeft: notification.is_read
                      ? "4px solid transparent"
                      : "4px solid #17d39a",
                  }}
                >
                  <strong>{notification.title}</strong>

                  <p style={{ marginTop: 6 }}>{notification.body}</p>

                  <p
                    style={{
                      marginTop: 8,
                      fontSize: 12,
                      color: "var(--pm-muted)",
                    }}
                  >
                    {new Date(notification.created_at).toLocaleString(
                      "en-NG"
                    )}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}