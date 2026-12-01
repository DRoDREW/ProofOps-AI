import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEMO_ROLE_COOKIE, getAppSession } from "@/lib/auth/session";

const roleSchema = z.object({
  role: z.enum(["manager", "supervisor", "technician"]),
});

export async function GET() {
  const session = await getAppSession();
  return NextResponse.json({ session });
}

export async function POST(request: NextRequest) {
  try {
    const parsed = roleSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    const response = NextResponse.json({ role: parsed.data.role, mode: "demo" });
    response.cookies.set(DEMO_ROLE_COOKIE, parsed.data.role, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
