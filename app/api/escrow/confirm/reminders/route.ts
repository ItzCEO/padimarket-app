import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export async function GET(req: NextRequest) {
  const secret = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cutoff = new Date(Date.now() - ONE_DAY_MS).toISOString();

  const { data: orders, error } = await supabaseAdmin
    .from("escrow_orders")
    .select("*")
    .eq("status", "held")
    .eq("seller_confirmed", true)
    .eq("buyer_confirmed", false)
    .lte("seller_confirmed_at", cutoff)
    .lt("reminder_count", 3);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let reminded = 0;

  for (const order of orders ?? []) {
    const lastSent = order.last_reminder_sent_at
      ? new Date(order.last_reminder_sent_at).getTime()
      : 0;

    if (Date.now() - lastSent < ONE_DAY_MS) {
      continue;
    }

    const nextCount = Number(order.reminder_count ?? 0) + 1;
    const now = new Date().toISOString();

    await supabaseAdmin.from("messages").insert({
      product_id: order.product_id,
      sender_id: order.seller_id,
      receiver_id: order.buyer_id,
      body: `PadiMarket Reminder (${nextCount}/3): The seller marked this order as delivered. Please tap "Package Received Successfully" if you have received it, or raise a dispute if there is an issue.`,
    });

    await supabaseAdmin
      .from("escrow_orders")
      .update({
        reminder_count: nextCount,
        last_reminder_sent_at: now,
      })
      .eq("id", order.id);

    reminded += 1;
  }

  return NextResponse.json({ reminded });
}