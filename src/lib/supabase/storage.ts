import { createAdminClient } from "@/lib/supabase/admin";

export const EVIDENCE_BUCKET = "proofops-evidence";

export async function createEvidenceSignedUrl(path: string, expiresInSeconds = 3600): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:")) {
    return path;
  }

  const admin = createAdminClient();
  if (!admin) return null;

  const { data, error } = await admin.storage
    .from(EVIDENCE_BUCKET)
    .createSignedUrl(path, expiresInSeconds);

  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}

export async function downloadEvidenceAsBase64(
  path: string,
): Promise<{ base64: string; mimeType: string } | null> {
  if (!path) return null;
  const admin = createAdminClient();
  if (!admin) return null;

  const { data, error } = await admin.storage.from(EVIDENCE_BUCKET).download(path);
  if (error || !data) {
    return null;
  }

  const buffer = Buffer.from(await data.arrayBuffer());
  const mimeType = data.type || (path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg");

  return {
    base64: buffer.toString("base64"),
    mimeType,
  };
}
