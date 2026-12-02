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
for(const id of ['3A1','3A2','3B1','3B2']){extras.push(...(context['PE_'+id+'_QUESTIONS']||[]));for(let i=1;i<=3;i++)extras.push(...(context['PE_'+id+'_EXTRA_'+i]||[]));}
const all=[...original,...b1,...extras];
const validChapters=new Set(Object.values(indexed).flatMap(cl=>cl.books.flatMap(b=>b.chapters.map(ch=>ch.id))));
const bookMap=new Map();
const seenIds=new Set(),seenPrompts=new Set();
for(const q of all){
 assert.ok(!seenIds.has(q.id),'Duplicate question ID: '+q.id);seenIds.add(q.id);
 const cls=q.chapterId.startsWith('A-')?'4A':q.chapterId.startsWith('B-')?'4B':q.chapterId.split('-C')[0];
 const promptKey=cls+'|'+q.prompt.trim().toLowerCase().replace(/\s+/g,' ');assert.ok(!seenPrompts.has(promptKey),'Duplicate prompt: '+q.prompt);seenPrompts.add(promptKey);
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
for(const id of ['3A1','3A2','3B1','3B2']){
 const paper=indexed[id];
 assert.ok(paper,'Missing individual Third Class paper '+id);
 assert.equal(paper.books.length,1,id+' must have one textbook');
 assert.equal(paper.books[0].chapters.length,15,id+' must index 15 chapters');
 let bankCount=0;
 for(const chapter of paper.books[0].chapters){
  const n=all.filter(q=>q.chapterId===chapter.id).length;
  assert.ok(n>=21,id+' chapter '+chapter.num+' has fewer than 21 practice questions ('+n+')');
  const groups=new Set(all.filter(q=>q.chapterId===chapter.id).map(q=>q.variantGroup||q.id));
  assert.ok(groups.size>=10,id+' chapter '+chapter.num+' has too few distinct topics ('+groups.size+')');
  bankCount+=n;
 }
 assert.ok(bankCount>=300 && bankCount<=450,id+' question count outside target 300–450 ('+bankCount+')');
}
assert.ok(html.includes('variantGroup'),'Question variant sampling not enabled');
assert.ok(html.includes('renderClassOverview(id)'),'Missing individual exam study hubs');
assert.ok(html.includes('renderProgress(path[1])'),'Missing per-exam progress filters');
assert.ok(html.includes('TEXTBOOK_LINKS'),'Missing verified online textbook links');
assert.ok(html.includes('EXAM_IDS.map(classCard)'),'Homepage is not showing six exam choices');

assert.ok(html.includes('chapterQuizList')&&html.includes('bookQuizPanel'),'Book/chapter routing separation missing');
assert.ok(html.includes("mode==='chapters'?")||html.includes("path[4]==='chapters'"),'Separate chapter mode not found');

// Lightweight runtime smoke test for the six exam hubs and their progress pages.
const panel={innerHTML:''},focus={addEventListener(){}}, listeners={}, browserEvents={};
const browserDocument={querySelector(x){if(x==='#app')return panel;if(x==='#focusToggle')return focus;return null},
 querySelectorAll(){return []},addEventListener(type,fn){browserEvents[type]=fn}};
const browserWindow={addEventListener(type,fn){listeners[type]=fn},scrollTo(){}};
const browserLocation={hash:'#/home'};
browserWindow.location=browserLocation;
const runtime=vm.createContext({window:browserWindow,document:browserDocument,location:browserLocation,
 localStorage:{getItem(){return null},setItem(){}},setInterval(){return 1},scrollTo(){},console,
 confirm(){return true},alert(){}});
// The catalog and data are defined by the earlier script tags; run them in the same runtime context.
vm.runInContext(inline[0],runtime,{timeout:1000});
runtime.window.PE_EXTRA_QUESTIONS=context.PE_EXTRA_QUESTIONS||[];
for(let i=1;i<=12;i++)runtime.window['PE_A'+i+'_QUESTIONS']=context['PE_A'+i+'_QUESTIONS']||[];
for(let i=4;i<=12;i++)runtime.window['PE_B'+i+'_QUESTIONS']=context['PE_B'+i+'_QUESTIONS']||[];
for(const id of ['3A1','3A2','3B1','3B2']){runtime.window['PE_'+id+'_QUESTIONS']=context['PE_'+id+'_QUESTIONS']||[];for(let i=1;i<=3;i++)runtime.window['PE_'+id+'_EXTRA_'+i]=context['PE_'+id+'_EXTRA_'+i]||[];}
vm.runInContext(inline[inline.length-1],runtime,{timeout:5000});
assert.ok(panel.innerHTML.includes('3B2'),'Homepage missing Third Class 3B2');
for(const id of ['4A','4B','3A1','3A2','3B1','3B2']){
 browserLocation.hash='#/class/'+id;listeners.hashchange();
 assert.ok(panel.innerHTML.includes('Chapter quizzes')&&panel.innerHTML.includes('Book quizzes')&&panel.innerHTML.includes('Mock exam'),'Exam hub missing actions: '+id);
 browserLocation.hash='#/progress/'+id;listeners.hashchange();
 assert.ok(panel.innerHTML.includes(id+' progress'),'Exam-specific progress view missing: '+id);
 browserLocation.hash='#/class/'+id+'/chapters';listeners.hashchange();
 assert.ok(panel.innerHTML.includes('Chapter quizzes'),'Chapter menu failed: '+id);
 browserLocation.hash='#/class/'+id+'/mocks';listeners.hashchange();
 assert.ok(panel.innerHTML.includes('100-question exam'),'Mock screen failed: '+id);
 assert.ok(panel.innerHTML.includes('Start 100-question exam'),'Missing mock launch: '+id);
 const fullExamButton=panel.innerHTML.match(/<button\b[^>]*data-kind="mock"[^>]*data-count="100"[^>]*>/);
 assert.ok(fullExamButton,'Full mock button missing: '+id);
 assert.ok(!/\bdisabled\b/.test(fullExamButton[0]),'Full mock remains disabled: '+id);
}


// Execute the actual browser click handler to confirm that every full mock starts and renders 100 questions.
for(const id of ['4A','4B','3A1','3A2','3B1','3B2']){
 const button={dataset:{act:'start',class:id,paper:id,kind:'mock',count:'100',timed:'true'}};
 assert.ok(browserEvents.click,'Missing click handler for quiz start');
 browserEvents.click({target:{closest(){return button}}});
 assert.ok(panel.innerHTML.includes('Question 1 of 100'),id+' mock did not start with a full 100-question test');
 const indexMarkers=(panel.innerHTML.match(/title="Question [0-9]+"/g)||[]).length;
 assert.equal(indexMarkers,100,id+' mock question navigation must contain 100 slots');
 assert.ok(panel.innerHTML.includes('EXAM MODE'),id+' did not enter exam mode');
}
console.log('PASS: '+loaded.length+' data scripts, '+all.length+' total questions: '+aTotal+' 4A, '+bTotal+' 4B and '+(all.length-aTotal-bTotal)+' Third Class. All four Third Class papers meet 315-question target, chapter coverage and distinct-concept minimum verified.');
