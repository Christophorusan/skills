// Reads oslo.config.yaml (the file the setup interview fills in). Falls back to the options example.
import fs from 'node:fs';
import YAML from 'yaml';

const DEFAULT_STAGES = ['prospect', 'warmed', 'contacted', 'replied', 'in_talks', 'customer', 'excluded'];

export function loadConfig() {
  const candidates = [process.env.OSLO_CONFIG, new URL('../oslo.config.yaml', import.meta.url).pathname,
    new URL('../../examples/options.yaml', import.meta.url).pathname].filter(Boolean);
  const file = candidates.find(f => fs.existsSync(f));
  const c = YAML.parse(fs.readFileSync(file, 'utf8')) || {};
  c.stages = c.stages?.length ? c.stages : DEFAULT_STAGES;
  c.team = c.team || [];
  c.product = c.product || { name: 'Your product' };
  c.fit = c.fit || {};
  c._file = file;
  return c;
}
