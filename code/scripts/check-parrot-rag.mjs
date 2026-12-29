import {config as loadEnv} from 'dotenv';
import {retrieveKnowledge} from '../src/lib/parrotRag.js';
loadEnv({path:'.env.local',quiet:true});loadEnv({quiet:true});
const cases=[
 ['我想下海看看珊瑚，要去哪里？','diving'],
 ['篮球怎样捡起来投篮？','basketball'],
 ['怎么拿冲浪板追海浪？','surfing'],
 ['造小屋需要多少木头和石头？','building'],
 ['除了钓鱼还有什么可以玩？','activities'],
 ['Where do I get diving equipment?','diving'],
 ['How can I dribble and shoot a basketball?','basketball'],
 ['Can I adopt or feed the cats and dogs?','wildlife'],
 ['怎么让鹦鹉飞到我的肩膀上？','parrot-flight'],
 ['How do I send the parrot back to its branch?','parrot-flight'],
];
let passed=0;
try {
 for(const [question,expected] of cases){
  const chunks=await retrieveKnowledge(question,{signal:AbortSignal.timeout(30000)});
  const ok=chunks?.some(c=>c.id===expected);if(ok)passed++;
  console.log(`${ok?'PASS':'FAIL'} ${question} => ${chunks?.map(c=>`${c.id}(${c.score.toFixed(3)})`).join(', ')}`);
 }
 console.log(`${passed}/${cases.length} retrieval checks passed (top 3).`);
 if(passed!==cases.length)process.exitCode=1;
 if(process.argv.includes('--chat')){
  const {createParrotHandlers}=await import('../src/lib/parrotChat.js');
  const handlers=createParrotHandlers();
  for(const question of ['篮球怎么捡起来投篮？','能不能造船去其他小岛？']){
   const request=new Request('http://localhost:3000/api/parrot/chat',{method:'POST',headers:{Origin:'http://localhost:3000','Content-Type':'application/json'},body:JSON.stringify({language:'zh',messages:[{role:'user',content:question}]})});
   const response=await handlers.POST(request),data=await response.json();
   console.log(JSON.stringify({question,status:response.status,...data}));
   if(!response.ok||!data.sources?.length)process.exitCode=1;
  }
 }
}catch{console.error('Retrieval check failed; inspect local RAG configuration and model availability.');process.exitCode=1;}
