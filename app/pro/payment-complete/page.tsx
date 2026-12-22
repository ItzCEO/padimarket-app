"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabase-client";

export default function ProPaymentComplete() {
  const router = useRouter();
  const [message, setMessage] = useState("Verifying your payment...");
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    const verifyPayment = async () => {
      const params = new URLSearchParams(window.location.search);
      const reference = params.get("reference");

      if (!reference) {
        setMessage("Payment reference is missing.");
        return;
      }

      try {
        const supabase = createSupabaseClient();

        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;

        if (!accessToken) {
          setMessage("Please sign in before subscribing.");
          return;
        }

        const response = await fetch(
          `/api/pro/verify?reference=${reference}`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok) {
          setMessage(data.error || "Payment verification failed.");
          return;
        }

        setIsSuccess(true);
        setMessage("PadiMarket Pro is now active.");

        setTimeout(() => {
          router.push("/");
        }, 3000);
      } catch (error) {
        setMessage("Something went wrong while verifying your payment.");
      }
    };

    verifyPayment();
  }, [router]);

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        textAlign: "center",
      }}
    >
      <div>
        <h1>
          {isSuccess ? "Payment successful" : "Verifying payment"}
        </h1>

        <p style={{ color: "#647182", marginTop: 12 }}>{message}</p>

        {isSuccess && (
          <button
            onClick={() => router.push("/")}
            style={{
              marginTop: 24,
              padding: "12px 20px",
              borderRadius: 999,
              background: "#17d39a",
              color: "#04231b",
              fontWeight: 800,
              border: "none",
              cursor: "pointer",
            }}
          >
            Back to PadiMarket
          </button>
        )}
      </div>
    </main>
  );
}