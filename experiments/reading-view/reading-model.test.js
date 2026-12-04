import {test} from "node:test";
import assert from "node:assert/strict";
import {buildView,normalize,defaults,nextReview,levels,goals,rhythms,presets} from "./reading-model.js";
const contains=(v,key)=>v.items.some(x=>x.id===key);
test("all 45 combinations have working navigation data and unique cards",()=>{
 for(const rhythm of Object.keys(rhythms))
 for(const level of Object.keys(levels))
 for(const goal of Object.keys(goals)){
   const v=buildView({rhythm,level,goal});
   assert.equal(new Set(v.items.map(x=>x.id)).size,v.items.length);
   assert.ok(v.items.every(x=>x.link[1].startsWith("#")));
   assert.equal(contains(v,"sources"),level==="pro");
 }
});
test("frequency changes the first thing shown",()=>{
 assert.equal(buildView(presets.daily).items[0].id,"reaction");
 for(const rhythm of ["quarter","half","year","two"])
  assert.equal(buildView({rhythm}).items[0].id,"weights");
});
test("learn and cash flow are voluntary goals, not guessed ages",()=>{
 assert.equal(buildView(presets.learn).items[0].id,"basics");
 assert.equal(buildView(presets.income).items[0].id,"cash");
 assert.equal(Object.hasOwn(normalize({age:75}),"age"),false);
});
test("month-end, leap day, and distinct intervals",()=>{
 assert.equal(nextReview("2026-01-31","quarter"),"2026-04-30");
 assert.equal(nextReview("2026-08-31","half"),"2027-02-28");
 assert.equal(nextReview("2024-02-29","year"),"2025-02-28");
 assert.equal(nextReview("2024-02-29","two"),"2026-02-28");
 assert.equal(nextReview("2026-12-04","day"),"");
});
test("bad values do not become links or dates",()=>{
 assert.deepEqual(normalize({rhythm:"toString",level:"bogus",goal:"bad",last:"2026-02-30"}),defaults);
 assert.deepEqual(normalize(null),defaults);
});
