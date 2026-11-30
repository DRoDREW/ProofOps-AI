import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyEvidence } from "@/lib/ai/verification";

const payloadSchema = z.object({
  completed_items: z.number().int().nonnegative(),
  required_items: z.number().int().positive(),
  has_after_image: z.boolean(),
  notes: z.string().max(3000),
});

export async function POST(request: NextRequest) {
  const parsed = payloadSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification data" }, { status: 400 });
  }

  const result = await verifyEvidence(
    parsed.data.completed_items,
    parsed.data.required_items,
    parsed.data.has_after_image,
    parsed.data.notes,
  );

  return NextResponse.json({ result, demo: !process.env.GEMINI_API_KEY });
}
