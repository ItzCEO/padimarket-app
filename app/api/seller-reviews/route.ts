import { NextResponse } from "next/server";
import { createSupabaseClient } from "@/lib/supabase-client";

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Missing authorization token" },
        { status: 401 }
      );
    }

    const accessToken = authHeader.replace("Bearer ", "");
    const supabase = createSupabaseClient();

    const { data: userData, error: userError } = await supabase.auth.getUser(
      accessToken
    );

    if (userError || !userData?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const buyerId = userData.user.id;
    const metadata = userData.user.user_metadata ?? {};

const fullName =
  metadata.full_name ||
  metadata.name ||
  userData.user.email?.split("@")[0] ||
  "";

const nameParts = fullName.trim().split(" ").filter(Boolean);

const reviewerName = nameParts.length
  ? `${nameParts[0]} ${nameParts.length > 1 ? nameParts[nameParts.length - 1].charAt(0) + "." : ""}`.trim()
  : "Verified buyer";

    const body = await request.json();
    const productId = body.productId;
    const sellerId = body.sellerId;
    const rating = Number(body.rating);
    const reviewText = body.reviewText?.trim() || null;

    if (!productId || !sellerId) {
      return NextResponse.json(
        { error: "Product and seller are required" },
        { status: 400 }
      );
    }

    if (!rating || rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: "Please choose a rating from 1 to 5 stars" },
        { status: 400 }
      );
    }

    const { data: existingReview } = await supabase
      .from("seller_reviews")
      .select("id")
      .eq("product_id", productId)
      .eq("buyer_id", buyerId)
      .maybeSingle();

    if (existingReview) {
      return NextResponse.json(
        { error: "You have already rated this seller for this product" },
        { status: 400 }
      );
    }

   const { error: insertError } = await supabase
  .from("seller_reviews")
  .insert({
    seller_id: sellerId,
    buyer_id: buyerId,
    product_id: productId,
    rating,
    review_text: reviewText,
    reviewer_name: reviewerName,
  });

   if (insertError) {
  console.error("Could not save review:", insertError);

  return NextResponse.json(
    {
      error: insertError.message,
      details: insertError.details,
      hint: insertError.hint,
    },
    { status: 500 }
  );
}

    return NextResponse.json({
      success: true,
      message: "Thank you for rating this seller",
    });
  } catch (error) {
    console.error("Seller review error:", error);
    return NextResponse.json(
      { error: "Could not save your review" },
      { status: 500 }
    );
  }
}