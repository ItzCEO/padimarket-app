import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

export async function POST(request: Request) {
  try {
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      return NextResponse.json(
        { error: "PAYSTACK_SECRET_KEY is not configured." },
        { status: 500 }
      );
    }

    const authHeader = request.headers.get("authorization");
    const token = authHeader?.replace("Bearer ", "").trim();

    if (!token) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 }
      );
    }

    const {
      data: { user },
      error: userError,
    } = await supabaseAdmin.auth.getUser(token);

    if (userError || !user) {
      return NextResponse.json(
        { error: "Invalid or expired session." },
        { status: 401 }
      );
    }

    const { amount } = await request.json();
    const amountNaira = Number(amount);

    if (!Number.isFinite(amountNaira) || amountNaira <= 0) {
      return NextResponse.json(
        { error: "Enter a valid withdrawal amount." },
        { status: 400 }
      );
    }

    const { data: bankAccount, error: bankError } = await supabaseAdmin
      .from("seller_bank_accounts")
      .select("recipient_code, bank_name, account_number, account_name")
      .eq("user_id", user.id)
      .single();

    if (bankError || !bankAccount?.recipient_code) {
      return NextResponse.json(
        { error: "Verify and save your bank account before withdrawing." },
        { status: 400 }
      );
    }

    const { data: seller, error: sellerError } = await supabaseAdmin
      .from("sellers")
      .select("wallet_balance")
      .eq("user_id", user.id)
      .single();

    if (sellerError || !seller) {
      return NextResponse.json(
        { error: "Seller wallet not found." },
        { status: 404 }
      );
    }

    const currentBalance = Number(seller.wallet_balance || 0);
    if (amountNaira > currentBalance) {
      return NextResponse.json(
        { error: "Insufficient wallet balance." },
        { status: 400 }
      );
    }

    const amountKobo = Math.round(amountNaira * 100);
    const reference = `pm_wd_${user.id.slice(0, 8)}_${Date.now()}`;

    const transferResponse = await fetch("https://api.paystack.co/transfer", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        source: "balance",
        amount: amountKobo,
        recipient: bankAccount.recipient_code,
        reference,
        reason: "PadiMarket seller wallet withdrawal",
      }),
    });

    const transferResult = await transferResponse.json();

    if (!transferResponse.ok || !transferResult.status) {
      return NextResponse.json(
        {
          error:
            transferResult.message || "Could not initiate Paystack transfer.",
        },
        { status: 400 }
      );
    }

    const nextBalance = Number((currentBalance - amountNaira).toFixed(2));

    const { data: updatedSeller, error: updateError } = await supabaseAdmin
      .from("sellers")
      .update({ wallet_balance: nextBalance })
      .eq("user_id", user.id)
      .eq("wallet_balance", currentBalance)
      .select("wallet_balance")
      .single();

    if (updateError || !updatedSeller) {
      console.error("Wallet deduction conflict:", updateError);
      return NextResponse.json(
        {
          error:
            "Transfer initiated, but wallet balance could not be synced. Contact support with reference: " +
            (transferResult.data?.reference || reference),
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      message: "Withdrawal initiated successfully.",
      reference: transferResult.data?.reference || reference,
      status: transferResult.data?.status || "pending",
      walletBalance: Number(updatedSeller.wallet_balance),
    });
  } catch (error) {
    console.error("Seller withdraw error:", error);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}