"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabase-client";

type Seller = {
  id: string;
  full_name: string;
  profile_image_url: string | null;
  verification_status: string | null;
  created_at: string;
  average_rating: number | null;
  total_reviews: number | null;
};

type Product = {
  id: string;
  title: string;
  price: number | string;
  location: string | null;
  condition: string | null;
  image_url: string | null;
  boosted_until: string | null;
};

type Review = {
  id: string;
  rating: number;
  review_text: string | null;
  reviewer_name: string | null;
  created_at: string;
};

export default function SellerProfilePage() {
  const supabase = createSupabaseClient();
  const router = useRouter();
  const params = useParams();
  const sellerId = params?.id as string;

  const [seller, setSeller] = useState<Seller | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [showAllProducts, setShowAllProducts] = useState(false);
const [fullScreenImage, setFullScreenImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadSeller() {
      if (!sellerId) return;

      try {
        const { data: sellerData, error: sellerError } = await supabase
          .from("sellers")
          .select(
            `
            id,
            full_name,
            profile_image_url,
            verification_status,
            created_at,
            average_rating,
            total_reviews
          `
          )
          .eq("user_id", sellerId)
          .single();

        if (sellerError || !sellerData) {
          setError("Seller not found.");
          setLoading(false);
          return;
        }

        setSeller(sellerData);

        const { data: productData, error: productError } = await supabase
          .from("products")
          .select(
            `
            id,
            title,
            price,
            location,
            condition,
            image_url,
            boosted_until
          `
          )
          .eq("seller_id", sellerId)
          .eq("status", "available")
          .order("boosted_until", {
            ascending: false,
            nullsFirst: false,
          })
          .order("created_at", { ascending: false });

        if (productError) {
          console.error("Error loading seller products:", productError);
        } else {
          setProducts(productData || []);
        }

        const { data: reviewData, error: reviewError } = await supabase
          .from("seller_reviews")
          .select(
            `
            id,
            rating,
            review_text,
            reviewer_name,
            created_at
          `
          )
          .eq("seller_id", sellerId)
          .order("created_at", { ascending: false });

        if (reviewError) {
          console.error("Could not load reviews:", reviewError);
        } else {
          setReviews(reviewData || []);
        }

        setLoading(false);
      } catch (loadError) {
        console.error("Could not load seller profile:", loadError);
        setError("Could not load this seller profile.");
        setLoading(false);
      }
    }

    loadSeller();
  }, [sellerId, supabase]);

  if (loading) {
    return (
      <main className="pm">
        <div className="shell">
          <p>Loading seller profile...</p>
        </div>
      </main>
    );
  }

  if (error || !seller) {
    return (
      <main className="pm">
        <div className="shell">
          <h1>Seller not found</h1>
          <p>{error}</p>
          <Link href="/" className="pill primary">
            Back to home
          </Link>
        </div>
      </main>
    );
  }

  const isVerified = seller.verification_status === "approved";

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
        <section className="section">
          <div className="seller-profile clay">
            <div className="seller-profile-head">
              {seller.profile_image_url ? (
  <img
    src={seller.profile_image_url}
    alt={seller.full_name}
    className="seller-avatar"
    onClick={() =>
      setFullScreenImage(seller.profile_image_url)
    }
    style={{
      cursor: "zoom-in",
    }}
  />
) : (
                <div className="seller-avatar seller-avatar-placeholder">
                  {seller.full_name?.charAt(0)?.toUpperCase() || "S"}
                </div>
              )}

              <div>
                <h1>{seller.full_name}</h1>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginTop: 6,
                  }}
                >
                  <span style={{ color: "#f5b301", fontSize: 18 }}>
                    {"★".repeat(Math.round(seller.average_rating || 0))}
                    {"☆".repeat(
                      5 - Math.round(seller.average_rating || 0)
                    )}
                  </span>

                  <span style={{ fontWeight: 700 }}>
                    {(seller.average_rating || 0).toFixed(1)}
                  </span>

                  <span
                    style={{
                      color: "var(--pm-muted)",
                      fontSize: 14,
                    }}
                  >
                    {seller.total_reviews || 0} reviews
                  </span>
                </div>

                <p>
                  {isVerified ? "✅ Verified seller" : "Seller"}
                  {" · "}
                  Member since{" "}
                  {new Date(seller.created_at).toLocaleDateString("en-NG", {
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
            </div>

            <section style={{ marginTop: 32 }}>
              <h2>Ratings and reviews</h2>

              {reviews.length === 0 ? (
                <p style={{ color: "var(--pm-muted)" }}>
                  No reviews yet.
                </p>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gap: 16,
                    marginTop: 16,
                  }}
                >
                  {reviews.map((review) => (
                    <div
                      key={review.id}
                      className="clay"
                      style={{ padding: 16 }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            color: "#f5b301",
                            fontSize: 18,
                          }}
                        >
                          {"★".repeat(review.rating)}
                          {"☆".repeat(5 - review.rating)}
                        </span>

                        <strong>
                          {review.reviewer_name || "Verified buyer"}
                        </strong>
                      </div>

                      {review.review_text && (
                        <p style={{ marginTop: 8 }}>
                          {review.review_text}
                        </p>
                      )}

                      <p
                        style={{
                          marginTop: 8,
                          fontSize: 12,
                          color: "var(--pm-muted)",
                        }}
                      >
                        {new Date(review.created_at).toLocaleDateString(
                          "en-NG",
                          {
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                          }
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <h2 style={{ marginTop: 32 }}>Items from this seller</h2>

            {products.length === 0 ? (
              <p>No listings found from this seller yet.</p>
            ) : (
              <div className="products">
                {(showAllProducts ? products : products.slice(0, 8)).map((product) => (
                  <Link
                    key={product.id}
                    href={`/product/${product.id}`}
                    className="product-link"
                  >
                    <article className="product clay">
                      <div className="product-media">
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.title}
                            className="product-photo"
                          />
                        ) : (
                          <span className="product-emoji">🛍️</span>
                        )}
                      </div>

                      <div className="product-body">
                        <span className="location">
                          📍 {product.location || "Lagos"}
                        </span>

                        <h3>
                          {product.boosted_until &&
                            new Date(product.boosted_until) >
                              new Date() && (
                              <span
                                style={{
                                  color: "#f59e0b",
                                  marginRight: 4,
                                }}
                              >
                                ⚡
                              </span>
                            )}
                          {product.title}
                        </h3>

                        <div className="product-foot">
                          <strong>
                            ₦
                            {Number(product.price).toLocaleString("en-NG")}
                          </strong>
                          <span className="view-button">View →</span>
                        </div>
                      </div>
                    </article>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
        {products.length > 8 && (
  <button
    onClick={() =>
      setShowAllProducts(!showAllProducts)
    }
    className="pill ghost"
    style={{
      marginTop: 16,
    }}
  >
    {showAllProducts
      ? "Show fewer products"
      : `View other products (${products.length - 8})`}
  </button>
)}
      </div>
      {fullScreenImage && (
  <div
    onClick={() => setFullScreenImage(null)}
    style={{
      position: "fixed",
      inset: 0,
      background: "rgba(0, 0, 0, 0.9)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 9999,
      cursor: "zoom-out",
      padding: 24,
    }}
  >
    <img
      src={fullScreenImage}
      alt={seller.full_name}
      style={{
        maxWidth: "100%",
        maxHeight: "100%",
        objectFit: "contain",
        borderRadius: 16,
      }}
    />
  </div>
)}
    </main>
  );
}