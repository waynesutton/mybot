// BrowserBear uses a temporary slot in memory so the check leaves saved characters alone.
import { execFileSync } from "node:child_process";
const bear = (...args) => execFileSync("browserbear", [...args,"--profile","agent"], {encoding:"utf8",timeout:60000}).trim();
const origin = new URL(process.argv[2] || "http://localhost:5396");
async function checkVisi() {
  const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
  const q = s => document.querySelector(s);
  const click = s => q(s).click();
  let count = 0;
  function check(ok, name) { if (!ok) throw Error(name); count++; }
  const scene = window.broski;
  const field = name => [...document.querySelectorAll(".visi-set label")].find(l=>l.firstChild.textContent===name).lastElementChild;
  const choose = (name,value) => { const input=field(name); input.value=value; input.dispatchEvent(new Event("change",{bubbles:true})); };
  const activity = () => q("#visi-activity").textContent;
  if (innerWidth<900) click("#morebtn");
  click("#gear");click("#tab-look");
  for(const d of document.querySelectorAll(".visi-set details")) d.open=true;
  await wait(360);
  check(!q("#breakdown,#layers") && q("#pane-look #copy-look") && q("#pane-settings #copy-embed"), "Look controls");
  check(q("#movebtn").previousElementSibling.id==="info","Move");
  check(q("#personedit").textContent.trim()==="Customize your bot","People label");
  const panel=q("#visi-options"),timing=q("#visi-mood"),motion=q("#visi-act"),play=q("#visi-accent");
  const roomy=el=>el.offsetWidth>0 && el.scrollWidth<=el.clientWidth+1 &&
    [...el.querySelectorAll("button,select,summary")].every(b=>b.offsetHeight>=44);
  const mood=id=>click(`#feelbtns [data-feeling=${id}]`);
  const names=el=>[...el.querySelectorAll("summary")].map(s=>s.textContent).join();
  check(roomy(panel) && roomy(timing),"Look width and tap sizes");
  check(names(panel)==="Character,Colours,Saved characters" && names(timing)==="Resting mood and timing" &&
    names(motion)==="Movement,Speech accents","sections");
  check(timing.previousElementSibling===q("#feelbtns") && ![...document.querySelectorAll(".visi-set label")].some(l=>l.firstChild.textContent==="Feeling"),"one mood picker");
  const share = q("#share-look");
  const order=()=>["#look-library","#visi-options","#share-look","#moods","#look-background","#look-duo"]
    .map(q).filter(el=>el.offsetHeight).map(el=>el.getBoundingClientRect().top);
  const down=list=>list.every((y,i)=>!i || y>list[i-1]);
  check(order().length===6 && down(order()),"Visi options above Mood");
  scene.setStyle("clay");
  check(order().length===5 && down(order()) && timing.hidden && motion.hidden,"Clay has no Visi options");
  scene.setStyle("visi");
  check(order().length===6 && down(order()) && share.offsetWidth>0,"Visi options after switching back");
  click("#tab-act");
  check(roomy(motion) && q("#stillbtn").offsetHeight>=44 && motion.getBoundingClientRect().top<q("#panelacts").getBoundingClientRect().top,"Act width and tap sizes");
  click("#tab-look");
  check(!q(".visi-set select option[value=speaking]"),"no competing activity");
  if(scene.still) click("#stillbtn");
  scene.setFeeling(null);await wait(160);
  mood("delighted");
  check(scene.selectedMood==="delighted" && q('#tray [data-feeling=delighted]').ariaPressed==="true","shared mood");
  check(field("Edit colours").value==="delighted","colours follow the mood");
  mood("cry");
  check(field("Edit colours").value==="deflated","Cry mapping");
  field("Hold").value="0.25";mood("angry");await wait(100);
  check(scene.selectedMood==="angry","held mood");
  await wait(500);
  check(scene.selectedMood===null && !q("#feelbtns .on"),"timed release");
  q("#tray [data-feeling=angry]").click();await wait(500);
  check(scene.selectedMood===null,"dock mood uses the hold");
  scene.setFeeling("curious");await wait(500);
  check(scene.selectedMood==="curious","replies ignore the hold");
  field("Hold").value="0";scene.setFeeling(null);await wait(160);
  choose("Resting mood","docile");
  check(scene.selectedMood===null && field("Edit colours").value==="docile","resting mood");
  mood("warm");choose("Resting mood","neutral");
  check(scene.selectedMood==="warm","resting mood waits for the playing mood");
  click("#tab-act");
  play.click();check(play.ariaPressed==="true","start accent");
  click("#tab-look");await wait(160);check(play.ariaPressed==="false","leave Act");
  click("#tab-act");play.click();scene.toggleGesture("sway");await wait(180);
  check(play.disabled && play.ariaPressed==="false" && scene.selectedMood==="warm","Act priority");
  scene.toggleGesture("sway");await wait(200);
  for (const [state,label] of [["thinking","thinking"],["listening","listening"],["speaking","speaking"],["searching","working"]]) {
    scene.setAssist(state);await wait(180);check(activity()===label && play.disabled,state);
  }
  scene.setAssist(null);await wait(220);
  choose("Form","ball");check(play.disabled,"ball");choose("Form","figure");
  click("#stillbtn");await wait(80);check(play.disabled && q("#stillbtn").ariaPressed==="true","still");click("#stillbtn");await wait(80);
  for(const name of ["call-on","chat-on"]) {
    document.body.classList.add(name);await wait(180);check(play.disabled,name);document.body.classList.remove(name);
  }
  await wait(200);
  check(!play.disabled,"release");
  let saved;
  const original=Storage.prototype;
  const read=original.getItem,write=original.setItem;
  try {
    original.getItem=function(k){return k==="emily.visi.3" ? saved : read.call(this,k)};
    original.setItem=function(k,v){if(k==="emily.visi.3")saved=v;else write.call(this,k,v)};
    click('[aria-label="Save slot 3"]');
    const data=JSON.parse(saved);
    check(!("activity" in data),"saved activity");
    saved=JSON.stringify({...data,activity:"speaking"});
    mood("angry");click('[aria-label="Load slot 3"]');await wait(180);
    check(activity()==="idle" && scene.selectedMood==="warm","legacy slot");
  } finally {original.getItem=read;original.setItem=write}
  click("#tab-settings");click("#movebtn");await wait(300);
  check(q("#joy").offsetWidth>0,"joystick");
  check(scene.gl.getError()===0,"WebGL");
  return count;
}
for(const width of [1280,390,320]){
  const id=bear("open",origin.origin+"/visi-license.txt","--id");
  try {
    const result=bear("eval",id,`(async()=>{
      const f=document.createElement("iframe");f.width=${width};f.height=810;
      f.src="/?style=visi";document.body.replaceChildren(f);
      for(let i=0;i<120;i++){
        if(f.contentWindow?.broski?.visi) return f.contentWindow.eval(${JSON.stringify("("+checkVisi+")()")});
        await new Promise(r=>setTimeout(r,100));
      }
      throw Error("Visi unavailable")
    })()`);
    console.log(width,result,"Visi checks passed");
  }finally{bear("close",id)}
}
