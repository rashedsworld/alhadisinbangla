// Themes, sidebar, full screen, word highlighting, word meanings and reading progress.
"use strict";
// Keep the word being read in the upper middle of the screen.
let lastWord=null,handsOff=0;
for(const type of ["wheel","touchmove"])addEventListener(type,()=>handsOff=Date.now()+4000,{passive:true});
function follow(word){
 if(!playing||!$("scroll").checked||Date.now()<handsOff)return;
 const r=word.getBoundingClientRect(),bottom=document.querySelector("footer").getBoundingClientRect().top;
 if(r.top<80||r.bottom>bottom-60)scrollBy({top:r.top-bottom*.35,behavior:"smooth"});
}
function markWord(charIndex){
 const words=document.querySelectorAll(".s.on .w");let hit;
 for(const w of words){if(+w.dataset.c<=charIndex)hit=w;w.classList.remove("on")}
 if(hit){hit.classList.add("on");if(hit!==lastWord){lastWord=hit;follow(hit);markTile(hit)}}
}

// ---- word by word (machine translation, fetched only when asked) ----
async function gtx(text,target){
 const query="?"+new URLSearchParams({client:"gtx",sl:"ar",tl:target,dt:"t",q:text});
 let response;
 try{response=await fetch("https://translate.googleapis.com/translate_a/single"+query);if(!response.ok)throw 0}
 catch{response=await fetch("proxy/translate"+query)}
 if(!response.ok)throw new Error("Word meanings are not available right now.");
 return (await response.json())[0].map(x=>x[0]||"").join("");
}
async function meanings(words,target){
 const unique=[...new Set(words)],known=read("words-"+target,{}),missing=unique.filter(w=>!known[w]);
 for(let i=0;i<missing.length;i+=40){
  const group=missing.slice(i,i+40);
  const lines=(await gtx(group.join("\n"),target)).split("\n");
  // Only trust the batch if every word came back on its own line.
  if(lines.length===group.length)group.forEach((w,j)=>known[w]=lines[j].trim());
  else for(const w of group)known[w]=(await gtx(w,target)).trim();
 }
 write("words-"+target,known);
 return words.map(w=>known[w]);
}
const arabicWords=h=>h.ar.split(/\s+/).map(w=>w.replace(/[^\u0621-\u0652\u0670-\u0671]/g,"")).filter(Boolean);
// The word list lives on the right and follows the hadith being read.
let wordsFor=null,restoreSide=false;
function showWords(open){
 const body=document.body;
 // On medium screens there is no room for both sides, so the book list hides meanwhile.
 if(open&&!body.classList.contains("words")&&innerWidth<1100&&!body.classList.contains("autohide")){body.classList.add("autohide");restoreSide=true}
 if(!open&&restoreSide){body.classList.remove("autohide");restoreSide=false}
 body.classList.toggle("words",open);$("words").hidden=!open;body.classList.remove("menu");
}
async function wordByWord(h){
 showWords(true);
 wordsFor=h.n;const box=$("words");
 box.replaceChildren(el("p","muted",`Hadith ${h.n}: loading word meanings…`));
 try{
  const words=arabicWords(h),bn=await meanings(words,"bn"),en=await meanings(words,"en");
  if(wordsFor!==h.n)return;
  const grid=el("div","grid");grid.dir="rtl";
  words.forEach((w,i)=>{
   const tile=el("button","tile"),b=el("span","",bn[i]),e=el("span","",en[i]);
   b.lang="bn";b.dir=e.dir="ltr";tile.dataset.i=i;
   tile.title="Hear this word";tile.onclick=()=>{halt();speech.say(w,"ar").catch(x=>toast(x.message))};
   tile.append(el("b","ar",w),b,e);grid.append(tile);
  });
  box.replaceChildren(el("p","muted",`Hadith ${h.n}. Machine translation of single words, without context. It can be wrong.`),grid);
 }catch(e){if(wordsFor===h.n){box.textContent=e.message||"Word meanings are not available right now.";wordsFor=null}}
}
function markTile(word){
 const article=word.closest("article");
 if(!word.closest(".text.ar")||rows[article.dataset.i]?.n!==wordsFor)return;
 const spans=[...article.querySelectorAll(".text.ar .w")].filter(w=>/[\u0621-\u0652\u0670-\u0671]/.test(w.textContent));
 const i=spans.indexOf(word),tiles=$("words").querySelectorAll(".tile");
 if(i<0||!tiles[i])return;
 tiles.forEach(t=>t.classList.remove("on"));tiles[i].classList.add("on");
 const list=$("words"),t=tiles[i].getBoundingClientRect(),l=list.getBoundingClientRect();
 if(t.top<l.top||t.bottom>l.bottom)list.scrollTop+=t.top-l.top-l.height/3;
}

// ---- progress and side panel ----
const today=()=>new Date().toLocaleDateString("en-CA");
function streak(){
 const days=new Set(read("days",[]));let n=0;const d=new Date();
 if(!days.has(today()))d.setDate(d.getDate()-1);
 while(days.has(d.toLocaleDateString("en-CA"))){n++;d.setDate(d.getDate()-1)}
 return n;
}
function onRead(h){
 write("read",[...new Set([...read("read",[]),h.n])]);
 write("days",[...new Set([...read("days",[]),today()])]);
 onView();
}
function onView(){
 const done=new Set(read("read",[])),count=rows.filter(h=>done.has(h.n)).length;
 const percent=rows.length?Math.round(count/rows.length*100):0;
 $("ring").style.setProperty("--p",percent);$("ringText").textContent=`${count}/${rows.length}`;
 $("streak").textContent=`🔥 Listening streak: ${streak()} days`;$("readCount").textContent=`Hadiths heard: ${done.size}`;
 const h=rows[pos.row];if(!h)return;
 if(!$("words").hidden&&wordsFor!==h.n)wordByWord(h);
 $("bannerText").textContent=`Sahih al-Bukhari · Book ${h.book}: ${bookName(h.book)} · Hadith ${h.n}`;
 const freq=new Map();
 for(const w of arabicWords(h))if(w.length>4)freq.set(w,(freq.get(w)||0)+1);
 $("vocab").replaceChildren(...[...freq].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([w])=>el("span","",w)));
}

// ---- theme, sidebar, full screen ----
// Runs after app.js has loaded, which defines read() and write().
document.addEventListener("DOMContentLoaded",()=>{
const theme=read("theme","");
document.documentElement.dataset.theme=$("theme").value=theme;
$("theme").onchange=()=>{document.documentElement.dataset.theme=$("theme").value;write("theme",$("theme").value)};
function autoHide(v){document.body.classList.toggle("autohide",v);$("pin").textContent=v?"Keep sidebar open":"Auto-hide sidebar";write("autohide",v)}
autoHide(read("autohide",false));
$("pin").onclick=()=>{autoHide(!document.body.classList.contains("autohide"));document.activeElement.blur()};
$("closeWords").onclick=()=>showWords(false);
$("full").hidden=!document.fullscreenEnabled;
$("full").onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
// On phones, a tap outside the drawer closes it.
document.addEventListener("click",e=>{if(!e.target.closest("#side,#menu"))document.body.classList.remove("menu")});
});

// ---- keep the screen awake while reading: a sleeping tablet stops the audio ----
let wakeLock=null;
async function keepAwake(){
 const want=document.body.classList.contains("playing")&&document.visibilityState==="visible";
 try{
  if(want&&(!wakeLock||wakeLock.released))wakeLock=await navigator.wakeLock?.request("screen");
  else if(!want&&wakeLock){await wakeLock.release();wakeLock=null}
 }catch{} // not supported or refused: reading still works
}
new MutationObserver(keepAwake).observe(document.body,{attributes:true,attributeFilter:["class"]});
document.addEventListener("visibilitychange",keepAwake);

// ---- full screen by button or double tap ----
const root=document.documentElement;
function toggleFull(){
 const enter=root.requestFullscreen||root.webkitRequestFullscreen;
 // iPhones have no full screen for pages: hide the app's own side areas instead.
 if(!enter)return document.body.classList.toggle("focus");
 if(document.fullscreenElement||document.webkitFullscreenElement)(document.exitFullscreen||document.webkitExitFullscreen).call(document);
 else Promise.resolve(enter.call(root)).catch(()=>document.body.classList.toggle("focus"));
}
let tapTime=0,tapX=0,tapY=0,wasPlaying=false;
document.addEventListener("click",e=>{
 if(e.target.closest("button,input,select,textarea,label,summary,a,aside,footer,#panel"))return;
 if(e.timeStamp-tapTime<350&&Math.hypot(e.clientX-tapX,e.clientY-tapY)<40){
  e.stopPropagation();tapTime=0;
  if(!wasPlaying)halt(); // the first tap started reading: a double tap should not
  toggleFull();
 }else{tapTime=e.timeStamp;tapX=e.clientX;tapY=e.clientY;wasPlaying=playing}
},true);
document.addEventListener("DOMContentLoaded",()=>{$("full").hidden=false;$("full").onclick=toggleFull});
document.addEventListener("DOMContentLoaded",()=>{$("scroll").checked=read("scroll",true);$("scroll").onchange=()=>write("scroll",$("scroll").checked)});
