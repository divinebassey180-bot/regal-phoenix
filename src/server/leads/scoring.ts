import { DEFAULT_COMPATIBILITY_WEIGHTS } from "@/lib/validation/phase4";
import type {
  CompatibilityWeights,
  ScoreBreakdownItem,
} from "@/types/platform";

export const CRITERION_LABELS: Record<keyof CompatibilityWeights, string> = {
  problem_fit: "Problem & Solution Fit",
  market_alignment: "Market & Segment Alignment",
  operational_readiness: "Operational Readiness",
  impact_potential: "Strategic Impact Potential",
  compliance_risk: "Compliance & Execution Safety",
};

export function normalizeWeights(
  weights: CompatibilityWeights
): CompatibilityWeights {
  const sum =
    weights.problem_fit +
    weights.market_alignment +
    weights.operational_readiness +
    weights.impact_potential +
    weights.compliance_risk;

  if (sum <= 0) {
    return DEFAULT_COMPATIBILITY_WEIGHTS;
  }

  return {
    problem_fit: (weights.problem_fit / sum) * 100,
    market_alignment: (weights.market_alignment / sum) * 100,
    operational_readiness: (weights.operational_readiness / sum) * 100,
    impact_potential: (weights.impact_potential / sum) * 100,
    compliance_risk: (weights.compliance_risk / sum) * 100,
  };
}

export function computeWeightedCompatibilityScore(
  rawScores: Record<keyof CompatibilityWeights, { score: number; rationale: string }>,
  weights: CompatibilityWeights
): {
  overallScore: number;
  normalizedWeights: CompatibilityWeights;
  breakdown: ScoreBreakdownItem[];
} {
  const normalizedWeights = normalizeWeights(weights);
  const criteria = Object.keys(CRITERION_LABELS) as Array<
    keyof CompatibilityWeights
  >;

  let total = 0;
  const breakdown: ScoreBreakdownItem[] = criteria.map((criterion) => {
    const rawScore = Math.max(
      0,
      Math.min(100, Number(rawScores[criterion]?.score ?? 0))
    );
    const weight = normalizedWeights[criterion];
    total += (rawScore * weight) / 100;

    return {
      criterion,
      label: CRITERION_LABELS[criterion],
      score: Number(rawScore.toFixed(2)),
      weight: Number(weight.toFixed(2)),
      rationale: rawScores[criterion]?.rationale?.trim() || "No rationale provided.",
    };
  });

  return {
    overallScore: Number(Math.max(0, Math.min(100, total)).toFixed(2)),
    normalizedWeights,
    breakdown,
  };
}
