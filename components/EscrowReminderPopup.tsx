"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createSupabaseClient } from "@/lib/supabase-client";

type PendingOrder = {
  id: string;
  product_id: string;
  amount_kobo: number;
  seller_confirmed_at: string | null;
};

function formatNaira(kobo: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format((kobo || 0) / 100);
}

export default function EscrowReminderPopup() {
  const supabase = createSupabaseClient();
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    async function checkPendingConfirmations() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return;

      const { data } = await supabase
        .from("escrow_orders")
        .select("id, product_id, amount_kobo, seller_confirmed_at")
        .eq("buyer_id", userData.user.id)
        .eq("status", "held")
        .eq("seller_confirmed", true)
        .eq("buyer_confirmed", false)
        .order("seller_confirmed_at", { ascending: true });

      if (data && data.length > 0) {
        setPendingOrders(data as PendingOrder[]);
      }
    }

    checkPendingConfirmations();
  }, [supabase]);

  if (dismissed || pendingOrders.length === 0) return null;

  const firstOrder = pendingOrders[0];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(0, 0, 0, 0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "var(--pm-surface, #ffffff)",
          color: "var(--pm-text, #111827)",
          borderRadius: 16,
          padding: 24,
          border: "1px solid var(--pm-border, #e5e7eb)",
          boxShadow: "0 20px 40px rgba(0,0,0,0.25)",
        }}
      >
        <h3 style={{ margin: "0 0 8px", fontSize: 18 }}>
          Action Required: Confirm Your Delivery
        </h3>

        <p style={{ margin: "0 0 12px", fontSize: 14, lineHeight: 1.5 }}>
          The seller marked your order of{" "}
          <strong>{formatNaira(firstOrder.amount_kobo)}</strong> as delivered.
          {pendingOrders.length > 1
            ? ` You have ${pendingOrders.length} orders waiting for confirmation.`
            : " Please confirm receipt in your messages once you have checked the item."}
        </p>

        <p style={{ margin: "0 0 18px", fontSize: 12, opacity: 0.78 }}>
          Your payment remains safely held in PadiMarket escrow until you tap{" "}
          <strong>Package Received Successfully</strong>.
        </p>

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            style={{
              padding: "10px 14px",
              borderRadius: 999,
              border: "1px solid var(--pm-border, #d1d5db)",
              background: "transparent",
              color: "var(--pm-text, #111827)",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Remind me later
          </button>

          <Link
            href="/messages"
            onClick={() => setDismissed(true)}
            style={{
              padding: "10px 16px",
              borderRadius: 999,
              background: "#0b9e77",
              color: "#ffffff",
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            Go to Messages
          </Link>
        </div>
      </div>
    </div>
  );
}