const SEVERITY_ORDER = {
  error: 0,
  warning: 1,
  success: 2,
  advice: 3
};

function generateTeamSummary(hasAdvices, ctx) {
  const t = ctx.mode.terms.turn1;
  return hasAdvices
    ? "Team composition looks solid! Review the tactical advice below for specific encounter nuances."
    : `Team composition looks solid! All requirements for ${t} are fully met with no warnings.`;
}

// A mode turns rules off ONLY through `mode.disable`. Warn (once) about ids that
// match no rule, so a typo or a renamed rule doesn't silently re-enable it.
const warnedDisabled = new Set();
function warnUnknownDisabled(mode, rules) {
  for (const id of mode.disable || []) {
    const key = `${mode.id}:${id}`;
    if (warnedDisabled.has(key) || rules.some((r) => r.id === id)) continue;
    warnedDisabled.add(key);
    console.warn(`[team-evaluator] mode "${mode.id}" disables unknown rule "${id}"`);
  }
}

export function evaluateTeam(team, ctx, rules) {
  const results = [];
  warnUnknownDisabled(ctx.mode, rules);
  for (const rule of rules) {
    if ((ctx.mode.disable || []).includes(rule.id)) continue;
    const value = rule.check(team, ctx);
    if (rule.fire(value, ctx)) {
      const raw = rule.message(value, ctx);
      const messages = Array.isArray(raw) ? raw : [raw];
      for (const message of messages) {
        results.push({ id: rule.id, severity: rule.severity || "warning", message });
      }
    }
  }

  const hasBlockers = results.some(
    (r) => r.severity === "error" || r.severity === "warning"
  );
  const hasAdvices = results.some((r) => r.severity === "advice");

  if (!hasBlockers && team.length > 0) {
    results.push({
      id: "team-all-clear",
      severity: "success",
      message: generateTeamSummary(hasAdvices, ctx)
    });
  }

  return results.sort((a, b) => {
    const priorityA = SEVERITY_ORDER[a.severity] ?? 99;
    const priorityB = SEVERITY_ORDER[b.severity] ?? 99;
    return priorityA - priorityB;
  });
}