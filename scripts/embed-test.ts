import { rrf, estNeurons, DIMS, STORED_DIMS_CAP, DAILY_NEURON_CAP } from "../src/kbembed";
let fails = 0; const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error("FAIL", m); } else console.log("ok  ", m); };
const r = rrf([["b1", "b2", "b3"], ["b3", "p9", "b1"]]);
ok(r[0].key === "b1" || r[0].key === "b3", "a hit in both lists ranks first");
ok(r.find((x) => x.key === "p9")!.in.join() === "1", "meaning-only hit is tagged meaning");
ok(r.find((x) => x.key === "b2")!.in.join() === "0", "keyword-only hit is tagged keyword");
ok(rrf([[], []]).length === 0, "empty lists give nothing");
// projected usage for the backfill: 350 eps, ~10 blocks, ~46 positions, 1 digest each
const vecs = 350 * (10 + 46 + 1), chars = 350 * (10 * 600 + 46 * 300 + 1500);
ok(vecs * DIMS < STORED_DIMS_CAP, `projected ${(vecs * DIMS / 1e6).toFixed(1)}M stored dims is under the ${STORED_DIMS_CAP / 1e6}M guard`);
ok(estNeurons(chars) < DAILY_NEURON_CAP, `whole backfill embeds in ${estNeurons(chars).toFixed(0)} neurons, under one day's ${DAILY_NEURON_CAP} guard`);
console.log(`projected: ${vecs} vectors, ${(vecs * DIMS / 1e6).toFixed(2)}M dims (allowance 10M), ${estNeurons(chars).toFixed(1)} neurons total (allowance 10,000/day)`);
process.exit(fails ? 1 : 0);
