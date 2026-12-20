// Nightly: writes today's suggestions for every live member. Runs as a Coolify scheduled task in the API container.
import { createDb } from '../db';
import { runDailyMatches } from '../matching';

const result = await runDailyMatches(createDb());
console.log('[daily-matches]', JSON.stringify(result));
process.exit(0);
