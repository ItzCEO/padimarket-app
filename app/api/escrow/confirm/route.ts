import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const token = authHeader?.replace("Bearer ", "");

    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    }

    const { orderId } = await req.json();
    if (!orderId) {
      return NextResponse.json(
        { error: "orderId is required" },
        { status: 400 }
      );
    }

    const { data: order, error: orderError } = await supabaseAdmin
      .from("escrow_orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.status !== "held") {
      return NextResponse.json(
        { error: `Order is already ${order.status}` },
        { status: 400 }
      );
    }

    const isSeller = order.seller_id === user.id;
    const isBuyer = order.buyer_id === user.id;

    if (!isSeller && !isBuyer) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Irreversible lock: once confirmed, it cannot be undone or re-clicked
    if (isSeller && order.seller_confirmed) {
      return NextResponse.json(
        { error: "You have already confirmed delivery. This cannot be undone." },
        { status: 400 }
      );
    }

    if (isBuyer && order.buyer_confirmed) {
      return NextResponse.json(
        { error: "You have already confirmed receipt. This cannot be undone." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const updates: Record<string, unknown> = {};

    if (isSeller) {
      updates.seller_confirmed = true;
      updates.seller_confirmed_at = now;
    }

    if (isBuyer) {
      updates.buyer_confirmed = true;
      updates.buyer_confirmed_at = now;
    }

    const nextSellerConfirmed = isSeller ? true : order.seller_confirmed;
    const nextBuyerConfirmed = isBuyer ? true : order.buyer_confirmed;

    // Release ONLY when both Seller AND Buyer confirm
    const shouldRelease = nextSellerConfirmed && nextBuyerConfirmed;

    if (shouldRelease) {
      const feePercent = Number(order.fee_percent ?? 15);
      const platformFeeKobo = Math.round(
        Number(order.amount_kobo) * (feePercent / 100)
      );
      const sellerPayoutKobo = Number(order.amount_kobo) - platformFeeKobo;

      updates.status = "released";
      updates.platform_fee_kobo = platformFeeKobo;
      updates.seller_payout_kobo = sellerPayoutKobo;
      updates.released_at = now;

      const { data: updatedOrder, error: updateError } = await supabaseAdmin
        .from("escrow_orders")
        .update(updates)
        .eq("id", orderId)
        .eq("status", "held")
        .select()
        .single();

      if (updateError || !updatedOrder) {
        return NextResponse.json(
          { error: "Order could not be released" },
          { status: 409 }
        );
      }

      const { data: wallet } = await supabaseAdmin
        .from("seller_wallets")
        .select("available_balance_kobo")
        .eq("seller_id", order.seller_id)
        .maybeSingle();

      const currentBalance = Number(wallet?.available_balance_kobo ?? 0);
      const newBalance = currentBalance + sellerPayoutKobo;

      const { error: walletError } = await supabaseAdmin
        .from("seller_wallets")
        .upsert(
          {
            seller_id: order.seller_id,
            available_balance_kobo: newBalance,
            updated_at: now,
          },
          { onConflict: "seller_id" }
        );

      if (walletError) {
        return NextResponse.json(
          { error: "Order released but wallet update failed" },
          { status: 500 }
        );
      }

      return NextResponse.json({
        status: "released",
        order: updatedOrder,
        sellerPayoutKobo,
        platformFeeKobo,
      });
    }

    // Only one side confirmed — keep money held in escrow
    const { data: updatedOrder, error: updateError } = await supabaseAdmin
      .from("escrow_orders")
      .update(updates)
      .eq("id", orderId)
      .select()
      .single();

    if (updateError) {
      return NextResponse.json(
        { error: "Could not save confirmation" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: "held",
      order: updatedOrder,
    });
  } catch (err) {
    console.error("Escrow confirm error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}