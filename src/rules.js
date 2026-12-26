// Rules describe how the app should behave. A person decides which ones count.
import fs from 'node:fs';

const STATUSES = ['suggested', 'approved', 'rejected'];
const UNITS = { s: 1000, m: 60_000, h: 3_600_000 };
const STEPS = ['open', 'press', 'fill', 'wait'];
const EXPECTS = ['can_press', 'cannot_press', 'shows', 'does_not_show'];
const only = (o) => { const [k, ...more] = Object.keys(o); return more.length ? null : k; };

export function loadRules(file) {
  const rules = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(rules)) throw new Error(`${file} must contain a list of rules`);
  rules.forEach((r, i) => {
    const bad = (why) => { throw new Error(`Rule ${i + 1} in ${file}: ${why}`); };
    if (!r.id || !/^[\w-]+$/.test(r.id)) bad('needs an id made of letters, digits and dashes');
    if (rules.findIndex((x) => x.id === r.id) !== i) bad(`the id "${r.id}" is used twice`);
    if (!r.rule) bad('needs a "rule" sentence');
    if (!STATUSES.includes(r.status)) bad(`status must be one of ${STATUSES.join(', ')}`);
    if (!Array.isArray(r.steps) || !r.steps.every((s) => STEPS.includes(only(s)))) bad(`each step must be one of ${STEPS.join(', ')}`);
    if (!r.expect || !EXPECTS.includes(only(r.expect))) bad(`expect must be one of ${EXPECTS.join(', ')}`);
    for (const s of r.steps) if (s.wait) duration(s.wait);
  });
  return rules;
}

export function decide(file, id, status) {
  const rules = loadRules(file); const rule = rules.find((r) => r.id === id);
  if (!rule) throw new Error(`No rule called "${id}" in ${file}`);
  rule.status = status;
  fs.writeFileSync(file, JSON.stringify(rules, null, 2) + '\n');
  return rule;
}

export function duration(text) {
  const m = /^(\d+(?:\.\d+)?)\s*(s|m|h)$/.exec(text);
  if (!m) throw new Error(`"${text}" is not a time; write it like 20s, 5m or 1h`);
  return m[1] * UNITS[m[2]];
}

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const findControl = async (s, name) => (await s.controls()).find((c) => same(c.name, name));

/** Follows a rule's steps. Returns whether it held, or why it could not be checked. */
export async function checkRule(s, rule) {
  await s.goto(s.run.url);
  for (const step of rule.steps) {
    if (step.open) await s.goto(step.open);
    if (step.wait) await s.fastForward(duration(step.wait), step.wait);
    if (step.press) {
      const c = await findControl(s, step.press);
      if (!c || c.disabled) return { problem: `"${step.press}" was not there to press` };
      const r = await s.click(c);
      if (r.skipped) return { problem: `"${step.press}" looks irreversible, so it was not pressed` };
      if (r.failed) return { problem: `"${step.press}" could not be pressed` };
    }
    if (step.fill) for (const [name, value] of Object.entries(step.fill)) {
      const c = await findControl(s, name);
      if (!c) return { problem: `There was no field called "${name}"` };
      await s.fill(c, value);
    }
  }
  await s.settle();
  const [kind, value] = Object.entries(rule.expect)[0];
  if (kind.endsWith('press')) {
    const c = await findControl(s, value); const can = !!c && !c.disabled;
    return { held: can === (kind === 'can_press'), saw: can ? `"${value}" can be pressed` : `"${value}" ${c ? 'is switched off' : 'is not on the screen'}` };
  }
  const there = (await s.text()).toLowerCase().includes(value.toLowerCase());
  return { held: there === (kind === 'shows'), saw: `The page ${there ? 'shows' : 'does not show'} "${value}"` };
}

export function rulePersona(rule, results) {
  return {
    id: `rule-${rule.id}`, name: `Rule: ${rule.id}`, about: rule.rule, clock: true, ...(rule.phone && { viewport: { width: 390, height: 844 }, mobile: true }),
    async act(s) {
      const r = await checkRule(s, rule);
      results.push({ id: rule.id, rule: rule.rule, status: rule.status, ...r });
      if (r.problem || r.held) { s.note(r.problem ? `Could not check: ${r.problem}` : 'The rule holds'); return; }
      const sure = rule.status === 'approved';
      await s.find({ kind: sure ? 'rule-broken' : 'rule-question', severity: sure ? 'high' : 'medium', sure, title: sure ? `Broken rule: ${rule.rule}` : `Is this intended? The app does not follow: ${rule.rule}`, detail: r.saw, expected: rule.rule, key: rule.id });
    },
  };
}
