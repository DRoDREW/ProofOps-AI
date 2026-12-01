import { NextRequest, NextResponse } from "next/server";
import { getAppSession } from "@/lib/auth/session";
import { loadIntegrationConfigs, recordIntegrationEvent } from "@/lib/database/ops-store";
import { ingestExternalIncident } from "@/lib/integrations/ingest";
import { whatsappWebhookSchema } from "@/lib/validations/ops";

export async function GET(request: NextRequest) {
  // Support standard Meta WhatsApp Business Cloud API webhook challenge
  const mode = request.nextUrl.searchParams.get("hub.mode");
  const token = request.nextUrl.searchParams.get("hub.verify_token");
  const challenge = request.nextUrl.searchParams.get("hub.challenge");

  if (mode === "subscribe" && challenge) {
    const expected = process.env.WHATSAPP_VERIFY_TOKEN || "proofops-whatsapp-verify";
    if (token === expected) {
      return new NextResponse(challenge, { status: 200 });
    }
    return NextResponse.json({ error: "Verification token mismatch" }, { status: 403 });
  }

  const session = await getAppSession();
  const { events, live } = await loadIntegrationConfigs(session.organizationId);
  return NextResponse.json({
    events: events.filter((e) => e.provider === "whatsapp"),
    live,
  });
}

export async function POST(request: NextRequest) {
  try {
    const session = await getAppSession();
    const rawBody = await request.json();

    // Normalize either Meta Cloud webhook payload or simplified simulator payload
    let normalizedInput = rawBody;
    if (Array.isArray(rawBody?.entry)) {
      const msg = rawBody.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
      const contact = rawBody.entry?.[0]?.changes?.[0]?.value?.contacts?.[0];
      normalizedInput = {
        from: msg?.from ?? "unknown",
        sender_name: contact?.profile?.name ?? "WhatsApp User",
        message: msg?.text?.body ?? msg?.caption ?? "Maintenance report via WhatsApp",
        has_photo: Boolean(msg?.image),
        external_ref: msg?.id,
      };
    }

    const parsed = whatsappWebhookSchema.safeParse(normalizedInput);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid WhatsApp webhook payload", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const title = parsed.data.message.slice(0, 90);
    const ingested = await ingestExternalIncident({
      organizationId: session.organizationId,
      actorId: session.userId,
      actorName: parsed.data.sender_name,
      actorRole: "whatsapp_reporter",
      source: "whatsapp",
      title,
      description: `[WhatsApp from ${parsed.data.from}] ${parsed.data.message}`,
      location: parsed.data.location,
      assetCode: parsed.data.asset_code,
      hasPhoto: parsed.data.has_photo,
    });

    const missingCount = ingested.blindSpots.missing.length;
    const outboundReply =
      missingCount > 0
        ? `ProofOps AI received your report (${ingested.analysis.category} • ${ingested.analysis.urgency}). Please reply with: ${ingested.blindSpots.missing.slice(0, 3).join("; ")}.`
        : `ProofOps AI logged your report for ${ingested.assetLabel ?? ingested.location} (${ingested.analysis.category}). Supervisor review queued.`;

    const inboundEvent = await recordIntegrationEvent({
      organizationId: session.organizationId,
      provider: "whatsapp",
      direction: "inbound",
      eventType: "whatsapp_incident_intake",
      status: "processed",
      externalRef: parsed.data.external_ref ?? `wa-${Date.now()}`,
      payload: {
        from: parsed.data.from,
        sender_name: parsed.data.sender_name,
        message: parsed.data.message,
        asset_code: parsed.data.asset_code ?? null,
        completeness_score: ingested.blindSpots.completeness_score,
      },
      linkedIncidentId: ingested.persisted ? ingested.incidentId : null,
    });

    const outboundEvent = await recordIntegrationEvent({
      organizationId: session.organizationId,
      provider: "whatsapp",
      direction: "outbound",
      eventType: "whatsapp_blind_spot_prompt",
      status: "processed",
      externalRef: `wa-reply-${Date.now()}`,
      payload: {
        to: parsed.data.from,
        reply_text: outboundReply,
      },
      linkedIncidentId: ingested.persisted ? ingested.incidentId : null,
    });

    return NextResponse.json(
      {
        incident_id: ingested.incidentId,
        status: ingested.status,
        persisted: ingested.persisted,
        analysis: ingested.analysis,
        blind_spots: ingested.blindSpots,
        outbound_reply: outboundReply,
        events: [inboundEvent, outboundEvent],
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/integrations/whatsapp failed", error);
    return NextResponse.json({ error: "Unable to process WhatsApp webhook" }, { status: 500 });
  }
}
