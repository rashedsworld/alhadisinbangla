// Turns one short piece of text into sound. Returns when it has finished.
"use strict";
const speech=(()=>{
 const LOCALE={ar:"ar-SA",bn:"bn-BD",en:"en-US"};
 const AZURE={ar:"ar-SA-HamedNeural",bn:"bn-BD-NabanitaNeural",en:"en-US-JennyNeural"};
 const GOOGLE=["https://translate.google.com/translate_tts","proxy/tts"];
 const player=new Audio();
 let cancel=()=>{},onWord=()=>{};
 let settings=()=>({engine:"auto",speed:1,region:"",key:""});

 // Cut text into sentences of at most `max` characters: online voices refuse long requests.
 function split(text,max=180){
  const out=[];
  text=text.replace(/(রাযি|রাযী|রহ|রা|আ|সা|র)\./g,"$1\u0001");
  for(let part of text.match(/[^.!?।؟\n]+[.!?।؟'"”’)]*\s*|[.!?।؟\n]+\s*/g)||[]){
   while(part.length>max){
    let cut=Math.max(...["، ",", ","؛ ","; ",": "].map(m=>part.lastIndexOf(m,max-2)+m.length-1));
    if(cut<max/3)cut=part.lastIndexOf(" ",max);
    if(cut<1)cut=max;
    out.push(part.slice(0,cut+1));part=part.slice(cut+1);
   }
   if(part)out.push(part);
  }
  return out.map(s=>s.replaceAll("\u0001","."));
 }
 // Bangla honorific abbreviations, spoken in full. The text on screen is not changed.
 const FEMALE=/(আয়িশা|আয়েশা|ফাতিমা|ফাতেমা|হাফসা|মাইমূনা|মায়মূনা|সাওদা|সাফিয়্যা|আসমা|যায়নাব|যয়নাব|খাদীজা|(?<!ইবনু )উম্মু? [^\s()]+|(?<!ইবনু )উম্মে [^\s()]+)[হ্]*(\s*\([^)]*\))?[-\s]*$/;
 const HONORIFIC=/\(\s*[‘']?\s*(রাযিঃ?|রাযী|রাঃ|রা|রহঃ|রহ|র|আঃ|আ|সাঃ|সা)[.ঃ]*\s*\)|(?<![\u0980-\u09FF])(রাযি|রাযী|রাঃ|রহঃ|রহ|সাঃ)[.ঃ]*(?![\u0980-\u09FF])/g;
 const female=new RegExp(FEMALE.source.normalize("NFC"));
 function expandMap(text){
  let spoken="",from=0;const parts=[]; // [spoken start, spoken end, screen start, screen end]
  const add=(said,a,b)=>{parts.push([spoken.length,spoken.length+said.length,a,b]);spoken+=said};
  for(const m of text.matchAll(HONORIFIC)){
   const k=(m[1]||m[2]).replace("ঃ","");
   const full=k.startsWith("রহ")||k==="র"?"রাহিমাহুল্লাহ":k==="আ"?"আলাইহিস সালাম":k==="সা"?"সাল্লাল্লাহু আলাইহি ওয়াসাল্লাম"
    :female.test(text.slice(0,m.index).normalize("NFC"))?"রাযিয়াল্লাহু আনহা":"রাযিয়াল্লাহু আনহু";
   add(text.slice(from,m.index),from,m.index);
   from=m.index+m[0].length;add(` ${full} `,m.index,from);
  }
  add(text.slice(from),from,text.length);
  const screen=i=>{
   const p=parts.find(p=>i<p[1])||parts[parts.length-1];
   // unchanged text maps letter for letter; an expansion maps to its abbreviation
   return p[1]-p[0]===p[3]-p[2]&&spoken.slice(p[0],p[1])===text.slice(p[2],p[3])?p[2]+i-p[0]:p[2]+Math.max(0,text.slice(p[2]).search(/\S/));
  };
  return {spoken,screen};
 }
 const expand=text=>expandMap(text).spoken;

 // Estimate when each word is spoken: longer words and punctuation pauses take more time.
 function timeline(text){
  let total=0;const words=[];
  for(const m of text.matchAll(/\S+/g)){
   const letters=m[0].replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u09CD]/g,"").match(/[\p{L}\p{M}\p{N}]/gu)?.length||0;
   const digits=m[0].match(/\p{N}/gu)?.length||0;
   const pause=/[.!?।؟]/.test(m[0])?5:/[,،؛;:ঃ]$/.test(m[0])?3:0;
   if(letters){words.push([total,m.index]);total+=letters+1+digits*3}
   total+=pause;
  }
  return {total,at:f=>{const t=f*total;let i=words[0]?.[1]??0;for(const [start,index] of words){if(start>t)break;i=index}return i}};
 }
 // Follow a clock on every screen frame. Returns a function that stops following.
 function follow(line,fraction){
  let frame;const tick=()=>{const f=fraction();if(f>=0)onWord(line.at(Math.min(f,1)));frame=requestAnimationFrame(tick)};
  tick();return ()=>cancelAnimationFrame(frame);
 }
 const deviceVoice=lang=>window.speechSynthesis?.getVoices().find(v=>v.lang.toLowerCase().startsWith(lang));

 const STALL=12000; // give up on a voice that has made no progress for this long
 const failure=(message,flags)=>Object.assign(new Error(message),flags);
 function device(text,lang){
  return new Promise((resolve,reject)=>{
   const voice=deviceVoice(lang);
   if(!voice)return reject(failure(`This device has no ${LOCALE[lang]} voice. Choose another voice source.`,{fatal:true}));
   const u=new SpeechSynthesisUtterance(text);
   u.voice=voice;u.lang=voice.lang;u.rate=settings().speed;
   // Some browsers never report the end of an utterance, so set a time limit.
   const timer=setTimeout(()=>{finish(reject,failure("The device voice stopped responding."));speechSynthesis.cancel()},STALL+text.length*250/u.rate);
   let stop=()=>{};
   const line=timeline(text);
   const guess=setTimeout(()=>{const began=performance.now();stop=follow(line,()=>(performance.now()-began+900)/(line.total*75/u.rate))},900);
   const finish=(done,value)=>{clearTimeout(guess);stop();clearTimeout(timer);u.onend=u.onerror=u.onboundary=null;done(value)};
   u.onboundary=e=>{clearTimeout(guess);stop();onWord(e.charIndex)};u.onend=()=>finish(resolve);u.onerror=()=>finish(reject,failure("The device voice failed."));
   cancel=()=>{finish(resolve);speechSynthesis.cancel()};
   speechSynthesis.resume();speechSynthesis.speak(u);
  });
 }
 function playURL(url,text){
  return new Promise((resolve,reject)=>{
   let timer,at=0,since=Date.now();
   const line=timeline(text);
   const stop=follow(line,()=>player.duration>0&&isFinite(player.duration)?(player.currentTime-.1)/Math.max(.1,player.duration-.35):-1);
   const finish=(done,value)=>{stop();clearInterval(timer);player.onended=player.onerror=player.ontimeupdate=null;done(value)};
   const fail=()=>finish(reject,failure("Could not play the online voice. Check your connection."));
   cancel=()=>{finish(resolve);player.pause()};
   player.onended=()=>finish(resolve);player.onerror=fail;player.src=url;
   player.playbackRate=settings().speed;
   timer=setInterval(()=>{
    if(player.currentTime!==at){at=player.currentTime;since=Date.now()}
    else if(Date.now()-since>STALL){
     // Paused by something outside the app (a call, headphones): do not restart by force.
     if(player.paused&&at>0)finish(reject,failure("Your device paused the audio. Press play to continue.",{fatal:true}));
     else fail();
     player.pause();
    }
   },1000);
   player.play().catch(e=>e.name==="NotAllowedError"?finish(reject,failure("The browser blocked the audio. Press play to continue.",{fatal:true})):fail());
  });
 }
 async function google(text,lang,alive){
  const query="?"+new URLSearchParams({ie:"UTF-8",client:"tw-ob",tl:lang,q:text});
  try{await playURL(GOOGLE[0]+query,text)}
  catch(e){if(alive())await playURL(GOOGLE[1]+query,text)}
 }
 const escapeXML=s=>s.replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
 async function azure(text,lang,alive){
  const {region,key}=settings();
  if(!/^[a-z0-9]+$/.test(region)||!key)throw failure("Enter your Azure region and key in Reading settings.",{fatal:true});
  const response=await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,{method:"POST",
   headers:{"Ocp-Apim-Subscription-Key":key,"Content-Type":"application/ssml+xml","X-Microsoft-OutputFormat":"audio-24khz-96kbitrate-mono-mp3"},
   body:`<speak version='1.0' xml:lang='${LOCALE[lang]}'><voice name='${AZURE[lang]}'>${escapeXML(text)}</voice></speak>`});
  if(!response.ok)throw failure(`Azure refused the request (${response.status}).`,{fatal:response.status===401||response.status===403});
  const url=URL.createObjectURL(await response.blob());
  try{if(alive())await playURL(url,text)}finally{URL.revokeObjectURL(url)}
 }
 let turn=0,failed=0;
 function once(piece,lang,alive,tries){
  const engine=settings().engine;
  // In automatic mode, a second try uses the online voice if the device voice failed.
  if(engine==="device"||(engine==="auto"&&deviceVoice(lang)&&!tries))return device(piece,lang);
  return (engine==="azure"?azure:google)(piece,lang,alive);
 }
 // Try three times, then skip the sentence. Stop only if several fail in a row.
 async function attempt(piece,lang,alive){
  for(let tries=0;alive();tries++){
   try{await once(piece,lang,alive,tries);failed=0;return}
   catch(e){
    if(!alive())return;
    if(e.fatal)throw e;
    if(tries<2){await new Promise(r=>setTimeout(r,700*(tries+1)));continue}
    if(++failed>=3){failed=0;throw e}
    return;
   }
  }
 }
 async function say(text,lang,word){
  const mine=++turn,alive=()=>mine===turn;
  const report=word||(()=>{}),{spoken,screen}=lang==="bn"?expandMap(text):{spoken:text,screen:i=>i};
  // Expanding can make a sentence too long for online voices, so cut it again.
  let before=0;
  for(const piece of split(spoken,190)){
   if(!alive())return;
   // Skip pieces with nothing to pronounce, such as a lone full stop.
   if(/[\p{L}\p{N}]/u.test(piece)){
    const offset=before;
    onWord=i=>report(screen(offset+i));
    await attempt(piece,lang,alive);
   }
   before+=piece.length;
  }
 }
 function stop(){turn++;cancel();cancel=()=>{}}
 window.speechSynthesis?.getVoices(); // ask early: some browsers load the list late
 return {split,expand,expandMap,timeline,say,stop,use:f=>settings=f};
})();
