// SQL comes only from accountStore's fixed parameterized statements, never the browser.
const pgSql=sql=>{let i=0;return sql.replaceAll('?',()=>'$'+(++i));};
export function postgresAccountDriver(prisma) {
  const query=(client,sql,args)=>client.$queryRawUnsafe(pgSql(sql),...args);
  return {query:(sql,args=[])=>query(prisma,sql,args),batch:commands=>prisma.$transaction(async tx=>{
    const result=[];for(const {sql,args} of commands)result.push(await query(tx,sql,args));return result;
  },{timeout:15000})};
}
export function d1AccountDriver(binding) {
  const prepare=({sql,args=[]})=>binding.prepare(sql).bind(...args);
  return {query:async(sql,args=[])=>{const result=await prepare({sql,args}).all();return result.results;},batch:async commands=>(await binding.batch(commands.map(prepare))).map(r=>r.results)};
}
