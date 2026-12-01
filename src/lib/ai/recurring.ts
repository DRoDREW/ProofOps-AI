export type RecurringSourceIncident = {
  id: string;
  title: string;
  status: string;
  urgency: string | null;
  created_at: string;
  asset_id: string | null;
  asset_code: string | null;
  asset_name: string | null;
  location: string | null;
  category: string | null;
};

export type RecurringInsight = {
  asset_id: string;
  asset_code: string;
  asset_name: string;
  location: string;
  category: string;
  count: number;
  incidents: Array<{
    id: string;
    title: string;
    status: string;
    created_at: string;
  }>;
  explanation: string;
  suggested_next_step: string;
};

export type RecurringAnalysisResult = {
  threshold: { count: number; days: number };
  total_incidents_in_window: number;
  insights: RecurringInsight[];
  by_category: Array<{ name: string; count: number }>;
  by_location: Array<{ name: string; count: number }>;
};

async function generateGroundedExplanation(
  assetCode: string,
  category: string,
  location: string,
  records: RecurringSourceIncident[],
): Promise<{ explanation: string; suggested_next_step: string }> {
  const fallback = {
    explanation: `${assetCode} has ${records.length} ${category} incidents within the last 30 days at ${location}.`,
    suggested_next_step:
      "Schedule a qualified root-cause inspection rather than repeating temporary maintenance.",
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fallback;

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const recordLines = records
    .map((r) => `- [${r.created_at.slice(0, 10)}] (${r.status}) ${r.title}`)
    .join("\n");

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Summarize this recurring maintenance pattern using ONLY the grounded records below.
Return ONLY JSON: {"explanation":"1-2 sentences","suggested_next_step":"1 concise human-reviewed recommendation"}
Do not invent causes or claim safety.

Asset: ${assetCode} (${location})
Category: ${category}
Incident count in 30 days: ${records.length}
Records:
${recordLines}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(15_000),
      },
    );

    if (!response.ok) return fallback;
    const payload = await response.json();
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string") return fallback;
    const parsed = JSON.parse(text);
    if (typeof parsed.explanation === "string" && typeof parsed.suggested_next_step === "string") {
      return {
        explanation: parsed.explanation,
        suggested_next_step: parsed.suggested_next_step,
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export async function analyzeRecurringIncidents(
  records: RecurringSourceIncident[],
  options: { thresholdCount?: number; windowDays?: number; withAi?: boolean } = {},
): Promise<RecurringAnalysisResult> {
  const thresholdCount = options.thresholdCount ?? 3;
  const windowDays = options.windowDays ?? 30;
  const withAi = options.withAi ?? true;

  const grouped = new Map<string, RecurringSourceIncident[]>();
  const categoryCounts = new Map<string, number>();
  const locationCounts = new Map<string, number>();

  for (const row of records) {
    const cat = row.category || "General";
    categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);

    const loc = row.location || "Unspecified";
    locationCounts.set(loc, (locationCounts.get(loc) ?? 0) + 1);

    if (!row.asset_id) continue;
    const key = `${row.asset_id}:${cat}`;
    grouped.set(key, [...(grouped.get(key) ?? []), row]);
  }

  const candidateGroups = [...grouped.values()]
    .filter((group) => group.length >= thresholdCount)
    .sort((a, b) => b.length - a.length);

  const insights: RecurringInsight[] = await Promise.all(
    candidateGroups.map(async (group) => {
      const first = group[0];
      const assetCode = first.asset_code ?? "Unknown asset";
      const assetName = first.asset_name ?? "Facility asset";
      const location = first.location ?? "Unspecified location";
      const category = first.category ?? "General";

      const narrative = withAi
        ? await generateGroundedExplanation(assetCode, category, location, group)
        : {
            explanation: `${assetCode} has ${group.length} ${category} incidents within ${windowDays} days at ${location}.`,
            suggested_next_step:
              "Consider a qualified, human-reviewed root-cause inspection rather than repeating temporary fixes.",
          };

      return {
        asset_id: first.asset_id!,
        asset_code: assetCode,
        asset_name: assetName,
        location,
        category,
        count: group.length,
        incidents: group.map((g) => ({
          id: g.id,
          title: g.title,
          status: g.status,
          created_at: g.created_at,
        })),
        ...narrative,
      };
    }),
  );

  return {
    threshold: { count: thresholdCount, days: windowDays },
    total_incidents_in_window: records.length,
    insights,
    by_category: [...categoryCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    by_location: [...locationCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
  };
}
