const { createSim } = require('../assets/sim.js');
for (const mode of ['greedy', 'safe']) {
  const sim = createSim();
  const s = sim.runToEnd(mode);
  const peak = Math.max(...s.history.map(h => h.likes));
  console.log(`--- ${mode} ---`);
  console.log('ticks', s.tick, 'peak likes', peak, 'final likes', s.likes, 'removed', s.removed, 'queue left', s.queue.length);
  console.log('accounts', s.accounts.map(a => `${a.id}:${a.state}:${a.actions}:${a.risk.toFixed(1)}`).join(' '));
  console.log('log lines', s.log.length);
  console.log(s.log.map(l => `  [${l.t}] ${l.text}`).slice(0, 8).join('\n'));
  console.log('  ...');
  console.log(s.log.slice(-4).map(l => `  [${l.t}] ${l.text}`).join('\n'));
}
