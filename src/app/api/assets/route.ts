import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";

const createAssetSchema = z.object({
  asset_code: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  location: z.string().trim().min(2).max(120),
});

export async function GET() {
  const session = await getAppSession();
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({
      assets: [
        {
          id: "21111111-1111-4111-8111-111111111111",
          asset_code: "AC-003",
          name: "Air Conditioner 3",
          category: "HVAC",
          location: "Office Level 2",
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          asset_code: "LIFT-001",
          name: "Passenger Lift 1",
          category: "Lift",
          location: "Main Lobby",
        },
        {
          id: "23333333-3333-4333-8333-333333333333",
          asset_code: "PUMP-004",
          name: "Water Pump 4",
          category: "Plumbing",
          location: "Basement",
        },
      ],
      demo: true,
    });
  }

  const { data, error } = await admin
    .from("assets")
    .select("id, asset_code, name, category, location, created_at")
    .eq("organization_id", session.organizationId)
    .order("asset_code", { ascending: true });

  if (error) {
    return NextResponse.json({ error: "Could not load assets" }, { status: 500 });
  }

  return NextResponse.json({ assets: data ?? [], demo: false });
}

export async function POST(request: NextRequest) {
  const session = await getAppSession();
  if (!canApproveWorkOrder(session.role)) {
    return NextResponse.json({ error: "Supervisor or manager role required" }, { status: 403 });
  }

  const parsed = createAssetSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid asset data" }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const { data, error } = await admin
    .from("assets")
    .insert({
      organization_id: session.organizationId,
      ...parsed.data,
    })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Could not create asset (code may already exist)" }, { status: 409 });
  }

  return NextResponse.json({ asset: data }, { status: 201 });
}
