"use strict";
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem("bukhari-"+k))??d}catch{return d}};
const write=(k,v)=>{try{localStorage.setItem("bukhari-"+k,JSON.stringify(v))}catch{}};
const NAMES={ar:"العربية",bn:"বাংলা",en:"English"},PAGE=20;
let books=[],rows=[],shown=0,book=0,run=0,playing=false;
// pos: which hadith in rows, and which sentence of it
let pos={row:0,part:0},done=0;
let order=read("order",["ar","bn","en"]),on=read("on",{ar:true,bn:true,en:true});
let marks=read("marks",[]);
const cache=new Map();

function toast(t){$("toast").textContent=t;$("toast").hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$("toast").hidden=true,5000)}
async function getJSON(path){
 if(!cache.has(path))cache.set(path,fetch(path).then(r=>{if(!r.ok)throw new Error(`Could not load ${path}`);return r.json()})
  .catch(e=>{cache.delete(path);throw e}));
 return cache.get(path);
}
const loadBook=id=>getJSON(`data/book-${id}.json`).then(list=>list.map(h=>({...h,book:id})));
const bookName=id=>books.find(b=>b.id===id)?.name||"";

// ---- display ----
// The sentences to be read for one hadith, in the chosen language order.
const parts=h=>order.filter(l=>on[l]&&h[l]).flatMap(lang=>speech.split(h[lang]).map(text=>({lang,text})));

function card(h,i){
 const a=el("article"),head=el("div","head");a.dataset.i=i;
 head.append(el("b","",`Hadith ${h.n} · ${bookName(h.book)}`));
 const listen=el("button","","▶ Listen");listen.onclick=()=>start(i,0);
 const saved=marks.some(m=>m.n===h.n);
 const mark=el("button","",saved?"★ Saved":"☆ Save");
 mark.onclick=()=>{
  const at=marks.findIndex(m=>m.n===h.n);
  if(at<0)marks.push({n:h.n,book:h.book});else marks.splice(at,1);
  write("marks",marks);mark.textContent=at<0?"★ Saved":"☆ Save";
 };
 const note=el("button","","✎ Note");
 note.onclick=()=>{
  const old=a.querySelector("textarea");if(old)return old.remove();
  const t=el("textarea");t.value=read("note-"+h.n,"");t.placeholder="Your note, kept in this browser";
  t.oninput=()=>write("note-"+h.n,t.value);a.append(t);t.focus();
 };
 const wbw=el("button","","⊞ Word by word");wbw.onclick=e=>{e.stopPropagation();wordByWord(h)};
 head.append(listen,wbw,mark,note);a.append(head);
 let index=0;
 for(const lang of order){
  if(!on[lang])continue;
  const p=el("p",`text ${lang}${lang==="ar"?" ar":""}`);p.lang=lang;p.dir=lang==="ar"?"rtl":"ltr";
  if(!h[lang]){p.textContent=`${NAMES[lang]}: no text for this number in the source.`;p.classList.add("muted")}
  else for(const text of speech.split(h[lang])){
   const s=el("span","s"),n=index++;let c=0;
   for(const t of text.split(/(\s+)/)){if(t.trim()){const w=el("span","w",t);w.dataset.c=c;s.append(w)}else s.append(t);c+=t.length}
  s.dataset.part=n;s.onclick=()=>start(i,n);p.append(s);
  }
  a.append(p);
 }
 return a;
}
function more(until=shown+PAGE){
 until=Math.min(until,rows.length);
 for(;shown<until;shown++)$("list").append(card(rows[shown],shown));
 $("more").hidden=shown>=rows.length;
}
function render(list,title,info){
 halt();rows=list;shown=0;pos={row:0,part:0};done=0;
 $("title").textContent=title;$("info").textContent=info;$("list").replaceChildren();more();
 $("now").textContent="Press play, or tap any sentence.";
 scrollTo(0,0);onView();
}
function highlight(){
 document.querySelectorAll(".current").forEach(e=>e.classList.remove("current"));
 document.querySelectorAll(".s.on,.w.on").forEach(e=>e.classList.remove("on"));
 if(pos.row>=shown)more(pos.row+1);
 const a=$("list").querySelector(`[data-i="${pos.row}"]`);if(!a)return;
 a.classList.add("current");onView();
 const s=a.querySelector(`[data-part="${pos.part}"]`);if(!s)return;
 s.classList.add("on");
 const r=s.getBoundingClientRect();
 if(r.top<0||r.bottom>innerHeight-160)s.scrollIntoView({block:"center",behavior:"smooth"});
}

// ---- playback ----
function setPlaying(v){playing=v;document.body.classList.toggle("playing",v);$("play").textContent=v?"⏸":"▶";$("play").setAttribute("aria-label",v?"Pause":"Play")}
function halt(){run++;speech.stop();setPlaying(false)}
async function start(row,part){
 halt();if(!rows[row])return;
 if(row!==pos.row)done=0;
 const mine=run;setPlaying(true);pos={row,part};
 try{
  while(mine===run){
   const h=rows[pos.row],list=parts(h);
   if(!list.length&&!order.some(l=>on[l]))throw new Error("Turn on at least one language in Reading settings.");
   write("last",{n:h.n,book:h.book});
   for(;pos.part<list.length;pos.part++){
    highlight();
    $("now").textContent=`Hadith ${h.n} · ${NAMES[list[pos.part].lang]}`;
    await speech.say(list[pos.part].text,list[pos.part].lang,markWord);
    if(mine!==run)return;
   }
   onRead(h);pos.part=0;
   if(++done<+$("times").value)continue;
   done=0;
   if(!$("auto").checked)break;
   if(pos.row+1<rows.length){pos.row++;continue}
   // End of a book: open the next one and carry on.
   const at=books.findIndex(b=>b.id===book);
   if(!book||at<0||!books[at+1])break;
   await openBook(books[at+1].id);
   return start(0,0);
  }
  setPlaying(false);
 }catch(e){if(mine===run){halt();toast(e.message)}}
}
function step(d){
 const row=pos.row+d;if(!rows[row])return;
 const was=playing;halt();pos={row,part:0};done=0;highlight();
 if(was)start(row,0);
}

// ---- navigation ----
let request=0;
async function openBook(id,number){
 const mine=++request;halt();
 try{
  const list=await loadBook(id),b=books.find(x=>x.id===id);
  if(mine!==request)return;
  book=id;render(list,b.name,`Book ${id} · ${b.count} entries · numbers ${b.first} to ${b.last}`);
  document.body.classList.remove("menu");
  document.querySelectorAll("nav button").forEach(x=>x.classList.toggle("on",+x.dataset.id===id));
  if(number!==undefined){
   pos.row=Math.max(0,list.findIndex(h=>h.n===number));highlight();
   $("list").querySelector(`[data-i="${pos.row}"]`)?.scrollIntoView();
  }
 }catch(e){toast(e.message)}
}
function goTo(n){
 const b=books.find(b=>n>=b.first&&n<=b.last);
 if(b)openBook(b.id,n);else toast("There is no hadith with that number.");
}
// Ignore Arabic vowel marks so that plain typing matches.
const plain=s=>s.normalize("NFC").replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u00AD]/g,"").replace(/[أإآ]/g,"ا").toLowerCase();
async function search(q){
 const mine=++request;q=plain(q.trim());if(q.length<2)return toast("Type at least two letters.");
 halt();const all=$("allBooks").checked||!book;
 $("info").textContent="Searching…";
 try{
  const source=all?(await Promise.all(books.map(b=>loadBook(b.id)))).flat():await loadBook(book);
  if(mine!==request)return;
  const hits=source.filter(h=>["ar","bn","en"].some(l=>plain(h[l]).includes(q)));
  if(all)book=0;
  render(hits,"Search results",`${hits.length} found ${all?"in all books":"in "+bookName(book)}`);
 }catch(e){toast(e.message)}
}
async function showMarks(){
 const mine=++request;
 try{
  const list=[];
  for(const m of marks){const h=(await loadBook(m.book)).find(h=>h.n===m.n);if(h)list.push(h)}
  if(mine!==request)return;
  book=0;render(list,"Bookmarks",list.length?`${list.length} saved`:"Nothing saved yet. Use ☆ Save on any hadith.");
 }catch(e){toast(e.message)}
}

// ---- settings ----
function drawLangs(){
 $("langs").replaceChildren(el("span","","Read in this order:"));
 order.forEach((l,i)=>{
  const label=el("label"),box=el("input");box.type="checkbox";box.checked=on[l];
  box.onchange=()=>{on[l]=box.checked;write("on",on);redraw()};
  label.append(box," "+NAMES[l]);
  const up=el("button","","←");up.title=`Read ${NAMES[l]} earlier`;up.disabled=!i;
  up.onclick=()=>{[order[i-1],order[i]]=[order[i],order[i-1]];write("order",order);drawLangs();redraw()};
  $("langs").append(label,up);
 });
}
function redraw(){
 halt();pos.part=0;const until=shown;shown=0;$("list").replaceChildren();more(Math.max(until,PAGE));highlight();
}
const saved=read("settings",{});
for(const id of ["engine","speed","times","size","region"])if(saved[id])$(id).value=saved[id];
$("auto").checked=saved.auto??true;$("key").value=read("azure-key","");
function apply(){
 write("settings",{...Object.fromEntries(["engine","speed","times","size","region"].map(i=>[i,$(i).value])),auto:$("auto").checked});
 write("azure-key",$("key").value);
 document.documentElement.style.setProperty("--z",$("size").value);
}
for(const id of ["engine","speed","times","size","region","key","auto"])$(id).addEventListener("change",apply);
apply();
speech.use(()=>({engine:$("engine").value,speed:+$("speed").value,region:$("region").value.trim(),key:$("key").value.trim()}));

$("play").onclick=()=>playing?halt():start(pos.row,pos.part);
$("prev").onclick=()=>step(-1);$("next").onclick=()=>step(1);
$("more").onclick=()=>more();
$("menu").onclick=()=>document.body.classList.toggle("menu");
$("showMarks").onclick=showMarks;
$("goForm").onsubmit=e=>{e.preventDefault();goTo(+$("goNumber").value)};
$("searchForm").onsubmit=e=>{e.preventDefault();search($("search").value)};
$("filter").oninput=()=>{const q=$("filter").value.toLowerCase();document.querySelectorAll("nav button").forEach(b=>b.hidden=!b.textContent.toLowerCase().includes(q))};

drawLangs();
(async()=>{
 try{
  books=await getJSON("data/books.json");
  for(const b of books){
   const x=el("button","",`${b.id}. ${b.name}`);x.dataset.id=b.id;
   x.append(el("small","",`Hadith ${b.first} to ${b.last}`));x.onclick=()=>openBook(b.id);$("books").append(x);
  }
  const last=read("last",null);
  await openBook(last?.book||books[0].id,last?.n);
 }catch(e){$("title").textContent="Could not load the data";$("info").textContent=e.message+". Run the app through a local server (see README)."}
})();
