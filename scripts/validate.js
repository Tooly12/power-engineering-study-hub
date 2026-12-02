/* Validate the published study hub with Node: no external packages required. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const base=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(base,'index.html'),'utf8');
const tags=[...html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/g)];
const inline=tags.map(x=>x[1]).filter(x=>x.trim().length);
assert.ok(inline.length>=2,'Missing inline application scripts');
for(const [i,source] of inline.entries()) new vm.Script(source,{filename:'inline-'+i+'.js'});
const context=vm.createContext({});context.window=context;
vm.runInContext(inline[0],context,{timeout:1000});
const loaded=[];
for(const [,src] of html.matchAll(/<script\s+src="([^"]+)"\s*><\/script>/g)){
  const file=path.resolve(base,src);assert.ok(file.startsWith(base+path.sep),'External scripts must remain inside repository');
  assert.ok(fs.existsSync(file),'Missing quiz data file: '+src);
  const code=fs.readFileSync(file,'utf8');vm.runInContext(code,context,{filename:src,timeout:2000});
  loaded.push(src);
}
const indexed=vm.runInContext('catalog',context);
const original=vm.runInContext('starterQuestions',context);
const b1=vm.runInContext('B1_STARTER_QUESTIONS',context);
const extras=[...(context.PE_EXTRA_QUESTIONS||[])];
for(let i=1;i<=12;i++) extras.push(...(context['PE_A'+i+'_QUESTIONS']||[]));
for(let i=4;i<=12;i++)extras.push(...(context['PE_B'+i+'_QUESTIONS']||[]));
const all=[...original,...b1,...extras];
const validChapters=new Set(Object.values(indexed).flatMap(cl=>cl.books.flatMap(b=>b.chapters.map(ch=>ch.id))));
const bookMap=new Map();
const seenIds=new Set(),seenPrompts=new Set();
for(const q of all){
 assert.ok(!seenIds.has(q.id),'Duplicate question ID: '+q.id);seenIds.add(q.id);
 const promptKey=q.prompt.trim().toLowerCase().replace(/\s+/g,' ');assert.ok(!seenPrompts.has(promptKey),'Duplicate prompt: '+q.prompt);seenPrompts.add(promptKey);
 assert.ok(validChapters.has(q.chapterId),'Question uses unknown chapter: '+q.chapterId);
 assert.ok(typeof q.prompt==='string'&&q.prompt.length>14,'Invalid question');
 assert.ok(Array.isArray(q.options)&&q.options.length===4,'Each question needs four choices: '+q.id);
 assert.ok(q.options.every(x=>typeof x==='string'&&x.trim().length>=1),'Missing choice: '+q.id);
 assert.ok(new Set(q.options.map(x=>x.trim().toLowerCase())).size===4,'Duplicate choices: '+q.id);
 assert.ok(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<4,'Invalid answer index: '+q.id);
 assert.ok(typeof q.explanation==='string'&&q.explanation.length>=20,'Missing explanation: '+q.id);
 const id=q.chapterId.replace(/-C\d+$/,'');bookMap.set(id,(bookMap.get(id)||0)+1);
}
const aBooks=indexed['4A'].books;
assert.equal(aBooks.length,12,'12 Fourth Class Part A books expected');
assert.equal(aBooks.reduce((s,b)=>s+b.chapters.length,0),56,'56 Part A chapters expected');
for(const b of aBooks){
 const total=b.chapters.reduce((n,ch)=>n+all.filter(q=>q.chapterId===ch.id).length,0);
 assert.ok(total>=25,b.id+' Part A book has fewer than 25 questions ('+total+')');
 for(const ch of b.chapters){
  const n=all.filter(q=>q.chapterId===ch.id).length;
  assert.ok(n>=5,b.id+' Chapter '+ch.num+' has fewer than 5 questions ('+n+')');
 }
}
const aTotal=aBooks.reduce((n,b)=>n+(bookMap.get(b.id)||0),0);
assert.ok(aTotal>=100,'Not enough Part A questions for a 100-question mock');
const bBooks=indexed['4B'].books;
assert.equal(bBooks.length,12,'12 Fourth Class Part B books expected');
assert.equal(bBooks.reduce((s,b)=>s+b.chapters.length,0),55,'55 Part B chapters expected');
for(const b of bBooks){
 const total=b.chapters.reduce((n,ch)=>n+all.filter(q=>q.chapterId===ch.id).length,0);
 assert.ok(total>=25,b.id+' book has fewer than 25 questions ('+total+')');
 for(const ch of b.chapters){
  const n=all.filter(q=>q.chapterId===ch.id).length;
  assert.ok(n>=5,b.id+' Chapter '+ch.num+' has fewer than 5 questions ('+n+')');
 }
}
const bTotal=bBooks.reduce((n,b)=>n+(bookMap.get(b.id)||0),0);
assert.ok(bTotal>=100,'Not enough 4B questions for a mock exam');
assert.ok(html.includes('chapterQuizList')&&html.includes('bookQuizPanel'),'Book/chapter routing separation missing');
assert.ok(html.includes("mode==='chapters'?")||html.includes("path[4]==='chapters'"),'Separate chapter mode not found');
console.log('PASS: '+loaded.length+' data scripts, '+all.length+' total questions, '+aTotal+' Part A and '+bTotal+' Part B; 12 books/56 Part A chapters and 12 books/55 Part B chapters covered.');
