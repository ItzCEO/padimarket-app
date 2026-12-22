import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const reference = searchParams.get("reference");

    if (!reference) {
      return NextResponse.json(
        { error: "Payment reference is missing." },
        { status: 400 }
      );
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!secretKey) {
      return NextResponse.json(
        { error: "Paystack secret key is missing." },
        { status: 500 }
      );
    }

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return NextResponse.json(
        { error: "Supabase configuration is missing." },
        { status: 500 }
      );
    }

    const authorization = request.headers.get("authorization");
    const accessToken = authorization?.replace("Bearer ", "");

    if (!accessToken) {
      return NextResponse.json(
        { error: "Please sign in before subscribing." },
        { status: 401 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const { data: userData, error: userError } = await supabase.auth.getUser(
      accessToken
    );

    if (userError || !userData?.user) {
      return NextResponse.json(
        { error: "Please sign in before subscribing." },
        { status: 401 }
      );
    }

    const userId = userData.user.id;

    const paystackResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${reference}`,
      {
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      }
    );

    const paystackData = await paystackResponse.json();

    if (
      !paystackResponse.ok ||
      paystackData?.data?.status !== "success"
    ) {
      return NextResponse.json(
        { error: "Payment was not successful." },
        { status: 400 }
      );
    }

    const email = paystackData.data.customer.email;
    const amount = paystackData.data.amount;

    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + 1);

    const adminSupabase = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { data: existingSubscription, error: existingError } =
      await adminSupabase
        .from("pro_subscriptions")
        .select("id")
        .eq("user_id", userId)
        .maybeSingle();

    if (existingError) {
      console.error("Pro subscription lookup error:", existingError);

      return NextResponse.json(
        {
          error: "We could not activate Pro. Please try again.",
          details: existingError.message,
          code: existingError.code,
          hint: existingError.hint,
        },
        { status: 500 }
      );
    }

    if (existingSubscription) {
      const { error: updateError } = await adminSupabase
        .from("pro_subscriptions")
        .update({
          email,
          paystack_reference: reference,
          amount,
          status: "active",
          expires_at: expiresAt.toISOString(),
        })
        .eq("user_id", userId);

      if (updateError) {
        console.error("Pro subscription update error:", updateError);

        return NextResponse.json(
          {
            error: "We could not activate Pro. Please try again.",
            details: updateError.message,
            code: updateError.code,
            hint: updateError.hint,
          },
          { status: 500 }
        );
      }
    } else {
      const { error: insertError } = await adminSupabase
        .from("pro_subscriptions")
        .insert({
          user_id: userId,
          email,
          paystack_reference: reference,
          amount,
          status: "active",
          expires_at: expiresAt.toISOString(),
        });

      if (insertError) {
        console.error("Pro subscription insert error:", insertError);

        return NextResponse.json(
          {
            error: "We could not activate Pro. Please try again.",
            details: insertError.message,
            code: insertError.code,
            hint: insertError.hint,
          },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: "PadiMarket Pro is now active.",
    });
  } catch (error) {
    console.error("Pro verification error:", error);

    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}