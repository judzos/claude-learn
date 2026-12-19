// Illustrative Atlas model. Day 0 is today. These weights are a design
// experiment, not validated probabilities. History never ages out.
function recallState(events, id, day = 0) {
  const past = events.filter((e) => e.day <= day).sort((a, b) => a.day - b.day)
  const own = past.filter((e) => e.id === id)
  const taught = own.some((e) => e.kind === 'taught')
  const read = own.some((e) => e.kind === 'read')
  const checks = own.filter((e) => e.kind === 'check')
  const last = checks.at(-1)
  // A check can explicitly test a prerequisite. Never follow an entire
  // branch, count a simple visit, or let indirect support mask a later miss.
  const independent = (e) => e?.kind === 'check' && e.correct && !e.hint && e.sure !== false
  const supporting = new Set(
    past
      .slice(past.indexOf(last) + 1)
      .filter((e) => independent(last) && independent(e) && e.uses?.includes(id) && e.id !== id)
      .map((e) => Math.floor(e.day)),
  )
  const stableDays = new Set(checks.filter(independent).map((e) => Math.floor(e.day)))
  const halfLife = 6 + 7 * stableDays.size + 3 * Math.min(2, supporting.size)
  const days = last ? day - last.day : null
  let light = taught ? 0.23 : read ? 0.14 : 0
  let label = taught ? 'Taught, unchecked' : read ? 'Read only' : 'Unexplored'
  const response = own.findLast((e) => e.kind === 'response')
  if (response && !last) {
    label = 'Probe answered, unchecked'
    light = Math.max(light, 0.3 * Math.pow(0.5, (day - response.day) / 14))
  }
  if (last) {
    const peak = !last.correct ? 0.14 : last.hint ? 0.45 : last.sure === false ? 0.68 : 1
    light = peak * Math.pow(0.5, days / halfLife)
    label = !last.correct
      ? last.sure
        ? 'Recheck a confident miss'
        : 'Revisit'
      : light < 0.35
        ? 'Due for recall'
        : last.hint
          ? 'Recalled with help'
          : last.sure === false
            ? 'Correct, uncertain'
            : light < 0.65
              ? 'Worth checking'
              : 'Recalled unaided'
  }
  return { read, taught, checks, last, days, light, label, support: supporting.size }
}

// The standalone demo also loads this file directly as a classic script.
if (typeof module !== 'undefined') module.exports = recallState
