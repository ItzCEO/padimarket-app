import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(request: Request) {
  try {
    const authorization = request.headers.get("authorization");
    const accessToken = authorization?.replace("Bearer ", "");

    if (!accessToken) {
      return NextResponse.json(
        { error: "Please sign in." },
        { status: 401 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return NextResponse.json(
        { error: "Supabase configuration is missing." },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const { data: userData, error: userError } = await supabase.auth.getUser(
      accessToken
    );

    if (userError || !userData?.user) {
      return NextResponse.json(
        { error: "Please sign in." },
        { status: 401 }
      );
    }

    const userId = userData.user.id;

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

    const { data: subscription, error: subscriptionError } =
      await adminSupabase
        .from("pro_subscriptions")
        .select("status, expires_at")
        .eq("user_id", userId)
        .maybeSingle();

    if (subscriptionError) {
      console.error("Pro status error:", subscriptionError);

      return NextResponse.json(
        { error: "We could not check your Pro status." },
        { status: 500 }
      );
    }

    const isActive =
      subscription?.status === "active" &&
      new Date(subscription.expires_at) > new Date();

    return NextResponse.json({
      isPro: isActive,
      expires_at: subscription?.expires_at || null,
    });
  } catch (error) {
    console.error("Pro status error:", error);

    return NextResponse.json(
      { error: "Something went wrong." },
      { status: 500 }
    );
  }
}