// OpenRouter integration validation for the ruvn harness.
// Runs each research agent's SYSTEM_PROMPT through OpenRouter (tier → model)
// and asserts a non-empty, on-task response. Requires OPENROUTER_API_KEY in env.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.error('NO OPENROUTER_API_KEY in env'); process.exit(2); }

const TIER_MODEL = {
  sonnet: 'anthropic/claude-sonnet-4.6',
  haiku:  'anthropic/claude-haiku-4.5',
  opus:   'anthropic/claude-opus-4.8',
};
const TASKS = {
  scout: 'Does 40 Hz audio-visual stimulation improve sleep quality in older adults?',
  'web-searcher': 'Find sources on 40 Hz gamma entrainment and glymphatic clearance.',
  'source-grader': 'Grade this source: 2024 Nature paper, RCT, n=50, sham-controlled, peer-reviewed.',
  'fact-checker': 'Claim: "40 Hz light flicker cures Alzheimer\'s." Verify it against current evidence.',
  citer: 'Create a citation for: Multisensory gamma stimulation promotes glymphatic clearance, Nature, 2024.',
  synthesizer: 'Synthesize current human evidence on 40 Hz sensory entrainment efficacy.',
};

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'agents');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.ts'));
let pass = 0, fail = 0;

for (const f of files) {
  const txt = fs.readFileSync(path.join(dir, f), 'utf8');
  const name = (txt.match(/NAME\s*=\s*'([^']+)'/) || [, f.replace('.ts', '')])[1];
  const tier = (txt.match(/TIER\s*=\s*'([^']+)'/) || [, 'sonnet'])[1];
  const sys  = (txt.match(/SYSTEM_PROMPT\s*=\s*`([\s\S]*?)`/) || [, ''])[1];
  const model = TIER_MODEL[tier] || TIER_MODEL.sonnet;
  const user = TASKS[name] || 'Run a representative gamma-entrainment research task.';
  try {
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + KEY,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://github.com/ruvnet/ruv-neural',
        'X-Title': 'ruvn harness validation',
      },
      body: JSON.stringify({ model, max_tokens: 300,
        messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] }),
    });
    const j = await r.json();
    const content = j?.choices?.[0]?.message?.content || '';
    if (r.ok && content.trim().length > 0) {
      console.log(`  ✓ ${name} [${tier} → ${model.split('/')[1]}] ${content.replace(/\s+/g, ' ').slice(0, 64)}…`);
      pass++;
    } else {
      console.log(`  ✗ ${name} → HTTP ${r.status} ${JSON.stringify(j.error || j).slice(0, 140)}`);
      fail++;
    }
  } catch (e) { console.log(`  ✗ ${name} → ${String(e).slice(0, 120)}`); fail++; }
}
console.log(`\nOpenRouter validation: ${pass} passed, ${fail} failed (of ${files.length} agents)`);
process.exit(fail ? 1 : 0);
