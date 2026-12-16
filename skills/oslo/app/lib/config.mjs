// Reads oslo.config.yaml (the file the setup interview fills in). Falls back to the options example.
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import YAML from 'yaml';

const DEFAULT_STAGES = ['prospect', 'warmed', 'contacted', 'replied', 'in_talks', 'customer', 'excluded'];

// preset: 'hyperliquid' (or any examples/<name>.yaml) picks that example explicitly. Without one: OSLO_CONFIG,
// then the team's oslo.config.yaml, then the options example. Missing goals and groups come from the Hyperliquid preset.
export function loadConfig(preset = process.env.OSLO_PRESET) {
  const ex = n => fileURLToPath(new URL(`../../examples/${n}.yaml`, import.meta.url));
  const candidates = preset ? [ex(preset)] : [process.env.OSLO_CONFIG, fileURLToPath(new URL('../oslo.config.yaml', import.meta.url)), ex('options')].filter(Boolean);
  const file = candidates.find(f => fs.existsSync(f));
  if (!file) throw new Error(`no config found (preset: ${preset || 'none'})`);
  const c = YAML.parse(fs.readFileSync(file, 'utf8')) || {};
  // Stages written in the team's own config win over a sector's starting stages.
  c._ownStages = !!c.stages?.length && !file.includes('/examples/');
  c.stages = c.stages?.length ? c.stages : DEFAULT_STAGES;
  c.team = c.team || [];
  c.product = c.product || { name: 'Your product' };
  c.fit = c.fit || {};
  if (!c.goals) { const base = YAML.parse(fs.readFileSync(ex('hyperliquid'), 'utf8')); c.goals = base.goals; c.venue = c.venue || 'hyperliquid'; }
  c.groups = c.groups || [];
  c.venue = c.venue || 'hyperliquid';
  c._file = file;
  return c;
}
