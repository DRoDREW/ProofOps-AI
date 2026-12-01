import { connection } from "next/server";
import { getAppSession } from "@/lib/auth/session";
import { runTenScenarioEvaluation } from "@/lib/evaluation/scenarios";
import { EvaluationClient } from "@/components/evaluation-client";

export const instant = false;

export default async function EvaluationPage() {
  await connection();
  const session = await getAppSession();
  const initial = await runTenScenarioEvaluation({
    organizationId: session.organizationId,
  });

  return (
    <EvaluationClient
      initialRecords={initial.records}
      initialSummary={initial.summary}
      initialRecurringCheck={initial.recurring_check}
    />
  );
}
