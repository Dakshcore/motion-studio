// Test of the source half of the scope check: which block a line belongs to.
//   node scripts/fixtures/scope-check.mjs
import { blockSpans } from "../review-lib.mjs";

const text = [
  'export default function Page() {',        // 1
  '  return (',                              // 2
  '    <main>',                              // 3
  '      <PinScrub length={2}>',             // 4
  '        <p>inside the pin</p>',           // 5
  '        <Magnetic>',                      // 6
  '          <a href="#">nested</a>',        // 7
  '        </Magnetic>',                     // 8
  '      </PinScrub>',                       // 9
  '      <p>after the closing tag</p>',      // 10
  '      <ShaderHero colors={["#000"]} />',  // 11
  '      <p>after a self-closing block</p>', // 12
  '    </main>',                             // 13
  '  );',                                    // 14
  '}',                                       // 15
].join("\n");
const owner = blockSpans(text, ["PinScrub", "Magnetic", "ShaderHero"]);
const expected = { 3: "page", 4: "PinScrub", 5: "PinScrub", 6: "PinScrub > Magnetic", 7: "PinScrub > Magnetic", 8: "PinScrub > Magnetic", 9: "PinScrub", 10: "page", 11: "ShaderHero", 12: "page" };
let failed = 0;
for (const [line, want] of Object.entries(expected)) {
  const got = owner(Number(line)).label;
  if (got !== want) failed++;
  console.log(`line ${line}: ${got}${got === want ? "" : `  (expected ${want})`}`);
}
console.log(failed ? `FAIL: ${failed} wrong` : "PASS: 10 of 10 lines attributed correctly");
process.exit(failed ? 1 : 0);
