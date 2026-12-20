// Adds or removes the 30 sample ads: `npx tsx src/jobs/samples.ts add` or `... remove`. Run once in the API container.
import { createDb } from '../db';
import { addSamples, removeSamples } from '../samples';

const action = process.argv[2];
if (action !== 'add' && action !== 'remove') {
  console.error('Usage: samples.ts add|remove');
  process.exit(1);
}
const db = createDb();
const n = action === 'add' ? await addSamples(db) : await removeSamples(db);
console.log(`[samples] ${action === 'add' ? 'added' : 'removed'} ${n}`);
process.exit(0);
