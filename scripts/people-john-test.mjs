// node scripts/people-john-test.mjs <local port>
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as P from "../src/person-params.ts";

const john = { ...P.defaultPerson(), ...P.portraits.John };
const others = Object.keys(P.portraits).filter(name => name !== "John");
assert.equal(P.SHIRT_STYLES.length, P.pMax("shirtStyle")+1);
assert.equal(P.SHIRT.length, P.pMax("shirt"));
assert.equal(P.SHIRT.length, P.SHIRT_NAMES.length);
assert.equal(P.HAIR_KEYS[john.hair], "curtains");
assert.equal(P.P_KEYS.indexOf("shirtStyle"), 116);
for (const name of others) {
  const p = { ...P.defaultPerson(), ...P.portraits[name] };
  assert.equal(P.portraitName(p), name, name);
  const old = Buffer.from(P.encodePerson(p),"base64url").subarray(0,117);
  assert.deepEqual(P.decodePerson(old.toString("base64url")), p, name+" keeps its crew neck");
}
for (const values of Object.values(P.JOHN_AGES)) {
  const p = { ...john, ...values };
  assert.equal(P.portraitName(p), "John");
  assert.deepEqual(P.decodePerson(P.encodePerson(p)),p);
}
console.log(others.length + " earlier portraits and all three John links passed");

async function check(width, expected) {
  const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
  const saved = ["broski-person","broski-person-slots","broski-style"].map(k => [k,localStorage.getItem(k)]);
  const frame = document.createElement("iframe");
  frame.width = width;
  frame.height = 844;
  document.body.replaceChildren(frame);
  const ok = (value,msg) => { if (!value) throw Error(width+"px / "+msg); };
  try {
    localStorage.removeItem("broski-person-slots");
    await new Promise(resolve => { frame.onload = resolve; frame.src = "/?style=person"; });
    const w = frame.contentWindow, q = s => w.document.querySelector(s);
    for (let i=0; i<160 && !w.__personReal?.builds; i++) await wait(50);
    const scene = w.broski, ui = w.broskiPerson;
    ok(scene?.realActive(),"real renderer");
    q("#gear").click();
    if (q("[data-model=John]").hidden) q("#portrait-toggle").click();
    q("[data-model=John]").click();
    ok(ui.get().age===42 && ui.get().shirtStyle===2,"Look picker");
    q("#portrait-library .portrait-ages button:last-child").click();
    ok(ui.get().age===62 && q("[data-model=John]").ariaPressed==="true","Look age");
    ui.open();
    q(".pc-gallery").click();
    q("[data-portrait=John]").click();
    ok(ui.wears("John"),"second picker");
    ui.tab("body");
    const choose = (k,v) => q('[data-key="'+k+'"] [data-v="'+v+'"]').click();
    const slide = (k,v) => {
      const input = q('[data-key="'+k+'"] input');
      input.value = v;
      input.dispatchEvent(new w.Event("input"));
      input.dispatchEvent(new w.Event("change"));
    };
    for (const i of [0,1,2,3]) {
      choose("shirtStyle",i);
      ok(ui.get().shirtStyle===i && q("[data-key=zip]").hidden===(i!==3),"style "+i);
    }
    for (const value of [0,100,38]) {
      slide("zip", value);
      ok(ui.get().zip===value && q("[data-key=zip] output").textContent===value+"%","zip "+value);
    }
    for (let i=0;i<10;i++) choose("shirt",i);
    const mix=q("#person .pc-custom input");
    mix.value="#244b41"; mix.dispatchEvent(new w.Event("change"));
    slide("shoulders",76);
    await wait(800);
    for (const b of w.document.querySelectorAll("[data-key=shirtStyle] button")) {
      ok(b.offsetHeight>=44 && b.scrollWidth<=b.clientWidth+1,"style button fits");
    }
    ok(!q("[data-key=shirt] [aria-checked=true]") && scene.editingShirt,"custom color and Body camera");
    if (width<900) ok(scene.fr.s < .46 && scene.fr.y>.49,"zipper above phone sheet");
    ui.tab("face");
    ok(!scene.editingShirt,"normal framing restored");
    for (const [key,value] of [["ageLines",23],["greyHair",77]]) {
      slide(key,value);
      const input = q("[data-key="+key+"] input");
      ok(input.getAttribute("aria-valuetext")===value+"%" && ui.get().age===42,key+" independent setting");
    }
    const ages=q("#person .portrait-ages");
    for (const b of ages.children) {
      b.click();
      const p = ui.get(), age = +b.textContent;
      ok(!ages.hidden && +q("[data-key=age] output").textContent===age && +q("[data-key=age] input").value===age,"age label "+age);
      ok(Object.entries(expected[age]).every(([k,v])=>p[k]===v),"age and grooming "+age);
      ok(p.ageLines===23 && p.greyHair===77,"individual age settings survived");
      ok(p.shirtStyle===3 && p.zip===38 && p.shirt===10 && p.shoulders===76,"outfit survived");
      scene.pump(); await wait(310); scene.pump();
      ok(!scene.gl.getError() && w.__cards.style==="curtains","rendered age "+age);
    }
    for (const n of [21,100,54]) {
      slide("age",n);
      ok(ui.get().age===n && !ages.hidden,"age slider "+n);
    }
    ages.lastElementChild.click();
    q('[data-slot="0"][data-op=save]').click();
    const link=ui.link();
    ui.wear("Robin");
    const robin = ui.get();
    for (const button of q("#person .portrait-ages").children) {
      button.click();
      const age = Number(button.textContent);
      ok(button.ariaLabel==="Robin at "+age && button.ariaPressed==="true","Robin shortcut "+age);
      ok(Object.entries(robin).every(([k,v]) => ui.get()[k] === (k==="age" ? age : v)),"Robin retains styling");
      ok(q("[data-model=Robin]").ariaPressed==="true" && Number(q("[data-key=age] input").value)===age,"Robin retained");
    }
    ui.tab("body"); choose("shirtStyle",3);
    ok(ui.get().shirtStyle===3 && ui.get().hair!==40,"zip-up on Robin");
    q('[data-slot="0"][data-op=load]').click();
    ok(ui.link()===link && q("[data-key=zip] input").value==="38" && q(".pc-custom input").value==="#244b41","load slot");
    ui.close();
    await wait(350);
    const code = new URLSearchParams(new URL(link).hash.slice(1)).get("p");
    ok(localStorage.getItem("broski-person")===code && !scene.editingShirt,"last look");
    return code;
  } finally {
    frame.remove();
    for(const [k,v] of saved) if (v===null) localStorage.removeItem(k); else localStorage.setItem(k,v);
  }
}

const bear = (...args) => execFileSync("browserbear", [...args,"--profile","agent"], {encoding:"utf8", timeout:60000}).trim();
const tab = bear("open","http://127.0.0.1:"+Number(process.argv[2] || 5173)+"/visi-license.txt","--id");
try {
  for (const w of [390,1280]) {
    const code = bear("eval",tab,`(${check})(${w},${JSON.stringify(P.JOHN_AGES)})`).replaceAll('"',"");
    const decoded = P.decodePerson(code);
    assert.equal(P.shirtHex(decoded),"#244b41");
    assert.deepEqual(decoded, {...john,...P.JOHN_AGES[62],ageLines:23,greyHair:77,shirtStyle:3,zip:38,shoulders:76,shirt:10,shirtRed:36,shirtGreen:75,shirtBlue:65});
    console.log(w+"px passed both pickers, age, clothing, saved look and exact share code");
  }
} finally { bear("close",tab); }
