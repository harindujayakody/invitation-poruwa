// Daily: up to 2 suggested ads for each active member, with one push. Runs as a Coolify scheduled task in the API container.
import { createDb } from '../db';
import { runSuggestions } from '../suggestions';

const result = await runSuggestions(createDb());
console.log('[suggestions]', JSON.stringify(result));
process.exit(0);
