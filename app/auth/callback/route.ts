
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../lib/supabase-server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  const allowedNext =
    next === "/reset-password" ? "/reset-password" : "/";

  if (code) {
    const supabase = await createClient();

    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(`${origin}${allowedNext}`);
    }
  }

  return NextResponse.redirect(
    `${origin}/login?error=authentication_failed`
  );
}
