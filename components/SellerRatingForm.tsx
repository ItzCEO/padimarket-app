"use client";

import { useState } from "react";
import { createSupabaseClient } from "@/lib/supabase-client";

type SellerRatingFormProps = {
  productId: string;
  sellerId: string;
};

export default function SellerRatingForm({
  productId,
  sellerId,
}: SellerRatingFormProps) {
  const [rating, setRating] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const submitReview = async () => {
    setError("");
    setMessage("");

    if (rating === 0) {
      setError("Please choose a star rating");
      return;
    }

    try {
      setLoading(true);

      const supabase = createSupabaseClient();

      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;

      if (!userId) {
        setError("Please log in to rate this seller");
        return;
      }

      const metadata = sessionData?.session?.user?.user_metadata ?? {};

      const fullName =
        metadata.full_name ||
        metadata.name ||
        sessionData?.session?.user?.email?.split("@")[0] ||
        "";

      const nameParts = fullName.trim().split(" ").filter(Boolean);

      const reviewerName = nameParts.length
        ? `${nameParts[0]} ${
            nameParts.length > 1
              ? nameParts[nameParts.length - 1].charAt(0) + "."
              : ""
          }`.trim()
        : "Verified buyer";

      const { error: insertError } = await supabase
        .from("seller_reviews")
        .insert({
          seller_id: sellerId,
          buyer_id: userId,
          product_id: productId,
          rating,
          review_text: reviewText.trim() || null,
          reviewer_name: reviewerName,
        });

      if (insertError) {
  const errorInfo = {
    message: insertError.message,
    details: insertError.details,
    hint: insertError.hint,
    code: insertError.code,
    status: insertError.status,
  };

  console.error("Review insert error:", errorInfo);
  console.error(
    "Review insert error JSON:",
    JSON.stringify(errorInfo, null, 2)
  );

  setError(
    insertError.message ||
      insertError.details ||
      insertError.hint ||
      "Could not send your rating"
  );

  return;
}
      setMessage("Thank you for rating this seller");
      setReviewText("");
      setRating(0);
    } catch (submitError) {
      console.error(submitError);
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not send your rating"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="clay" style={{ padding: 20, marginTop: 24 }}>
      <h3>Rate this seller</h3>
      <p style={{ color: "var(--pm-muted)", fontSize: 14 }}>
        How was your experience with this seller?
      </p>

      <div style={{ display: "flex", gap: 8, margin: "16px 0" }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setRating(star)}
            style={{
              background: "none",
              border: "none",
              fontSize: 30,
              cursor: "pointer",
              color: star <= rating ? "#f5b301" : "#d7d7d7",
            }}
          >
            ★
          </button>
        ))}
      </div>

      <textarea
        value={reviewText}
        onChange={(event) => setReviewText(event.target.value)}
        placeholder="Write an optional review"
        rows={3}
        style={{
          width: "100%",
          padding: 12,
          borderRadius: 14,
          border: "1px solid var(--pm-border)",
          marginBottom: 12,
        }}
      />

      <button
        onClick={submitReview}
        disabled={loading}
        className="pill primary"
      >
        {loading ? "Sending..." : "Send"}
      </button>

      {message && (
        <p style={{ marginTop: 12, color: "#0b7a5d", fontWeight: 600 }}>
          {message}
        </p>
      )}

      {error && (
        <p style={{ marginTop: 12, color: "#d14343", fontWeight: 600 }}>
          {error}
        </p>
      )}
    </div>
  );
}