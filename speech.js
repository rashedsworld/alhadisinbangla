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
 function expand(text){
  return text.normalize("NFC").replace(HONORIFIC,(m,a,b,at,all)=>{
   const k=(a||b).replace("ঃ","");
   if(k.startsWith("রহ")||k==="র")return " রাহিমাহুল্লাহ ";
   if(k==="আ")return " আলাইহিস সালাম ";
   if(k==="সা")return " সাল্লাল্লাহু আলাইহি ওয়াসাল্লাম ";
   return female.test(all.slice(0,at))?" রাযিয়াল্লাহু আনহা ":" রাযিয়াল্লাহু আনহু ";
  });
 }
 const deviceVoice=lang=>window.speechSynthesis?.getVoices().find(v=>v.lang.toLowerCase().startsWith(lang));

 function device(text,lang){
  return new Promise((resolve,reject)=>{
   const voice=deviceVoice(lang);
   if(!voice)return reject(new Error(`This device has no ${LOCALE[lang]} voice. Choose another voice source.`));
   const u=new SpeechSynthesisUtterance(text);
   u.voice=voice;u.lang=voice.lang;u.rate=settings().speed;
   u.onboundary=e=>onWord(e.charIndex);u.onend=resolve;u.onerror=()=>reject(new Error("The device voice failed."));
   cancel=()=>{u.onend=u.onerror=null;speechSynthesis.cancel();resolve()};
   speechSynthesis.speak(u);
  });
 }
 function playURL(url){
  return new Promise((resolve,reject)=>{
   const fail=()=>reject(new Error("Could not play the online voice. Check your connection."));
   cancel=()=>{player.onended=player.onerror=player.ontimeupdate=null;player.pause();resolve()};
   player.ontimeupdate=()=>{if(player.duration)onWord(Math.floor(player.currentTime/player.duration*length))};
   player.onended=resolve;player.onerror=fail;player.src=url;
   player.playbackRate=settings().speed;
   player.play().catch(fail);
  });
 }
 async function google(text,lang,alive){
  const query="?"+new URLSearchParams({ie:"UTF-8",client:"tw-ob",tl:lang,q:text});
  try{await playURL(GOOGLE[0]+query)}
  catch(e){if(alive())await playURL(GOOGLE[1]+query)}
 }
 const escapeXML=s=>s.replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
 async function azure(text,lang,alive){
  const {region,key}=settings();
  if(!/^[a-z0-9]+$/.test(region)||!key)throw new Error("Enter your Azure region and key in Reading settings.");
  const response=await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,{method:"POST",
   headers:{"Ocp-Apim-Subscription-Key":key,"Content-Type":"application/ssml+xml","X-Microsoft-OutputFormat":"audio-24khz-96kbitrate-mono-mp3"},
   body:`<speak version='1.0' xml:lang='${LOCALE[lang]}'><voice name='${AZURE[lang]}'>${escapeXML(text)}</voice></speak>`});
  if(!response.ok)throw new Error(`Azure refused the request (${response.status}).`);
  const url=URL.createObjectURL(await response.blob());
  try{if(alive())await playURL(url)}finally{URL.revokeObjectURL(url)}
 }
 let turn=0,length=0;
 async function say(text,lang,word){
  const mine=++turn,alive=()=>mine===turn;
  const report=word||(()=>{}),spoken=lang==="bn"?expand(text):text;
  // Expanding can make a sentence too long for online voices, so cut it again.
  let before=0;
  for(const piece of split(spoken,190)){
   if(!alive())return;
   // Skip pieces with nothing to pronounce, such as a lone full stop.
   if(/[\p{L}\p{N}]/u.test(piece)){
    const offset=before;
    onWord=i=>report(Math.floor((offset+i)*text.length/spoken.length));length=piece.length;
    const engine=settings().engine;
    if(engine==="device"||(engine==="auto"&&deviceVoice(lang)))await device(piece,lang);
    else await (engine==="azure"?azure:google)(piece,lang,alive);
   }
   before+=piece.length;
  }
 }
 function stop(){turn++;cancel();cancel=()=>{}}
 window.speechSynthesis?.getVoices(); // ask early: some browsers load the list late
 return {split,expand,say,stop,use:f=>settings=f};
})();
