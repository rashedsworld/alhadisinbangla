// Download the Arabic, Bangla and English editions and split them into one file per book.
// Needs Node.js 18 or newer. Run from the project folder:  node tools/build_data.js
// Source: https://github.com/fawazahmed0/hadith-api (repository released under the Unlicense)
"use strict";
const fs=require("fs"),path=require("path");
const BASE="https://raw.githubusercontent.com/fawazahmed0/hadith-api/1/editions/";
const OUT=path.join(__dirname,"..","data");

async function load(lang){
 console.log("Downloading",lang);
 const response=await fetch(`${BASE}${lang}-bukhari.min.json`);
 if(!response.ok)throw new Error(`Download failed (${response.status})`);
 return response.json();
}
(async()=>{
 const ar=await load("ara"),bn=await load("ben"),en=await load("eng");
 const texts=d=>new Map(d.hadiths.map(h=>[h.hadithnumber,h.text.trim()]));
 const bangla=texts(bn),english=texts(en),names=en.metadata.sections;
 const books=new Map();let last=1,placed=0;
 for(const h of [...ar.hadiths].sort((a,b)=>a.hadithnumber-b.hadithnumber)){
  const n=h.hadithnumber;let book=h.reference.book;
  if(book)last=book;else{book=last;placed++} // no book in the source: keep with the hadith before
  if(!books.has(book))books.set(book,[]);
  books.get(book).push({n,ar:h.text.trim(),bn:bangla.get(n)||"",en:english.get(n)||""});
 }
 fs.mkdirSync(OUT,{recursive:true});
 const index=[...books].sort((a,b)=>a[0]-b[0]).map(([id,rows])=>{
  fs.writeFileSync(path.join(OUT,`book-${id}.json`),JSON.stringify(rows));
  return {id,name:names[id]||`Book ${id}`,first:rows[0].n,last:rows[rows.length-1].n,count:rows.length};
 });
 fs.writeFileSync(path.join(OUT,"books.json"),JSON.stringify(index));
 console.log(`${index.length} books, ${index.reduce((s,b)=>s+b.count,0)} entries, ${placed} placed by order`);
})().catch(e=>{console.error(e.message);process.exit(1)});
