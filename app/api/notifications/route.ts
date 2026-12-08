
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../lib/supabase-server";

const allowedCategories = [
  "trade",
  "bot",
  "account",
  "security",
  "system",
];

async function getAuthenticatedClient() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { supabase: null, user: null };
  }

  return { supabase, user };
}

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedClient();

  if (!supabase || !user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const requestedLimit = Number(
    request.nextUrl.searchParams.get("limit") || 50
  );

  const limit = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(Math.floor(requestedLimit), 1), 100)
    : 50;

  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
  console.error("NOTIFICATIONS GET ERROR:", error);
  return NextResponse.json(
    { error: "Unable to load notifications" },
    { status: 500 }
  );
}

  const { count, error: countError } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("is_read", false);

  if (countError) {
  console.error("NOTIFICATION COUNT ERROR:", countError);
  return NextResponse.json(
    { error: "Unable to load unread notification count" },
    { status: 500 }
  );
}

  return NextResponse.json(
    {
      notifications: data || [],
      unreadCount: count || 0,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedClient();

  if (!supabase || !user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  let body: {
    category?: string;
    title?: string;
    message?: string;
    metadata?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  const category = body.category || "system";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const message =
    typeof body.message === "string" ? body.message.trim() : "";

  if (!allowedCategories.includes(category)) {
    return NextResponse.json(
      { error: "Invalid notification category" },
      { status: 400 }
    );
  }

  if (!title || title.length > 120 || !message || message.length > 1000) {
    return NextResponse.json(
      { error: "Title or message is invalid" },
      { status: 400 }
    );
  }

  const metadata =
    body.metadata &&
    typeof body.metadata === "object" &&
    !Array.isArray(body.metadata)
      ? body.metadata
      : {};

  const { data, error } = await supabase
    .from("notifications")
    .insert({
      user_id: user.id,
      category,
      title,
      message,
      metadata,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Unable to create notification" },
      { status: 500 }
    );
  }

  return NextResponse.json({ notification: data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedClient();

  if (!supabase || !user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  let body: {
    id?: string;
    is_read?: boolean;
    mark_all_read?: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  if (body.mark_all_read === true) {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false);

    if (error) {
      return NextResponse.json(
        { error: "Unable to mark notifications as read" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  }

  if (
    typeof body.id !== "string" ||
    typeof body.is_read !== "boolean"
  ) {
    return NextResponse.json(
      { error: "A notification ID and read status are required" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("notifications")
    .update({ is_read: body.is_read })
    .eq("id", body.id)
    .eq("user_id", user.id)
    .select()
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "Unable to update notification" },
      { status: 500 }
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Notification not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ notification: data });
}

export async function DELETE(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedClient();

  if (!supabase || !user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const id = request.nextUrl.searchParams.get("id");

  if (!id) {
    return NextResponse.json(
      { error: "Notification ID is required" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("notifications")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
  console.error("NOTIFICATIONS GET ERROR:", error);
  return NextResponse.json(
    { error: "Unable to load notifications" },
    { status: 500 }
  );
}

  if (!data) {
    return NextResponse.json(
      { error: "Notification not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true });
}
