import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

export async function GET(request: Request) {
  try {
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

    const { data: bankAccount } = await supabaseAdmin
      .from("seller_bank_accounts")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: seller } = await supabaseAdmin
      .from("sellers")
      .select("wallet_balance")
      .eq("user_id", user.id)
      .maybeSingle();

    return NextResponse.json({
      bankAccount: bankAccount || null,
      walletBalance: Number(seller?.wallet_balance || 0),
    });
  } catch (error) {
    console.error("Get bank details error:", error);
    return NextResponse.json(
      { error: "Something went wrong." },
      { status: 500 }
    );
  }
}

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

    const { bankName, bankCode, accountNumber } = await request.json();

    if (!bankName || !bankCode || !accountNumber) {
      return NextResponse.json(
        { error: "Bank name, bank code, and account number are required." },
        { status: 400 }
      );
    }

    const cleanAccountNumber = String(accountNumber).trim();
    if (!/^\d{10}$/.test(cleanAccountNumber)) {
      return NextResponse.json(
        { error: "Account number must be 10 digits." },
        { status: 400 }
      );
    }

    // 0. Lock check: prevent overwriting an already-saved bank account
    const { data: existingAccount, error: existingError } = await supabaseAdmin
      .from("seller_bank_accounts")
      .select("id, bank_name, bank_code, account_number, account_name")
      .eq("user_id", user.id)
      .maybeSingle();

    if (existingError) {
      console.error("Existing bank check error:", existingError);
      return NextResponse.json(
        { error: "Could not verify current bank account status." },
        { status: 500 }
      );
    }

    if (existingAccount?.id) {
      return NextResponse.json(
        {
          error:
            "Your payout bank account is verified and locked. Contact PadiMarket support to change it.",
          bankAccount: existingAccount,
        },
        { status: 409 }
      );
    }

    // 1. Resolve official account name with Paystack
    const resolveResponse = await fetch(
      `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(
        cleanAccountNumber
      )}&bank_code=${encodeURIComponent(String(bankCode))}`,
      {
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      }
    );

    const resolveResult = await resolveResponse.json();

    if (!resolveResponse.ok || !resolveResult.status) {
      return NextResponse.json(
        {
          error:
            resolveResult.message ||
            "We could not verify that bank account number.",
        },
        { status: 400 }
      );
    }

    const verifiedAccountName: string = resolveResult.data.account_name;

    // 2. Create Paystack transfer recipient
    const recipientResponse = await fetch(
      "https://api.paystack.co/transferrecipient",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "nuban",
          name: verifiedAccountName,
          account_number: cleanAccountNumber,
          bank_code: String(bankCode),
          currency: "NGN",
        }),
      }
    );

    const recipientResult = await recipientResponse.json();

    if (!recipientResponse.ok || !recipientResult.status) {
      return NextResponse.json(
        {
          error:
            recipientResult.message ||
            "We could not create your payout recipient.",
        },
        { status: 400 }
      );
    }

    const recipientCode: string = recipientResult.data.recipient_code;

    // 3. Save verified bank details
    const { data: savedAccount, error } = await supabaseAdmin
      .from("seller_bank_accounts")
      .upsert(
        {
          user_id: user.id,
          bank_name: String(bankName),
          bank_code: String(bankCode),
          account_number: cleanAccountNumber,
          account_name: verifiedAccountName,
          recipient_code: recipientCode,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id",
        }
      )
      .select("*")
      .single();

    if (error) {
      console.error("Bank details database error:", error);
      return NextResponse.json(
        { error: "We could not save your bank details." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: "Bank details verified and saved successfully.",
      bankAccount: savedAccount,
    });
  } catch (error) {
    console.error("Save bank details error:", error);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}