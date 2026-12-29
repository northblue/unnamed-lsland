import { createIslandState, validateIslandState } from '../game/islandState.js';
import { checkIslandRequest } from './requestAccess.js';
import { requestSession } from './requestSession.js';
import { authMode } from './authMode.js';
import { boundedJson } from './llmProvider.js';


const ISLAND_ID = 'local-island';
const headers = { 'Cache-Control': 'no-store' };
// Explicit projection keeps shared mode compatible with the pre-account schema.
// Adding a Prisma field must not make a legacy deployment read an unmigrated column.
const saveFields=Object.fromEntries(['id','name','wood','stone','playerX','playerZ','resourceState','buildings','catches','pond','revision','updatedAt'].map(key=>[key,true]));

function response(record) {
  return { revision: record.revision, updatedAt: record.updatedAt,
    state: validateIslandState({ version: 1, name: record.name, wood: record.wood, stone: record.stone, catches: record.catches, pond: record.pond,
      player: { x: record.playerX, z: record.playerZ }, resources: record.resourceState,
      buildings: record.buildings.map(({ id, type, x, z }) => ({ id, type, x, z })) }) };
}

export function createIslandHandlers({getPrisma,env=()=>process.env,session=requestSession}) {
return {
async GET(request) {
  if (!checkIslandRequest(request,false,env())) return Response.json({ error: 'localOnly' }, { status: 403, headers });
  const auth = await session(request,env());
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status, headers });
  try {
    const prisma = getPrisma();
    if(authMode(env())==='accounts') {
      const record=await prisma.island.findUnique({where:{ownerId:auth.user.id},select:saveFields});
      if(!record)return Response.json({error:'islandMissing'},{status:503,headers});
      return Response.json({...response(record),accountId:auth.user.id},{headers});
    }
    const initial = createIslandState();
    let record = await prisma.island.findUnique({ where: { id: ISLAND_ID },select:saveFields });
    if (!record) {
      try {
        record = await prisma.island.create({ data: { id: ISLAND_ID, name: initial.name, resourceState: initial.resources, buildings: [] },select:saveFields });
      } catch (error) {
        // Two first-time requests can race to initialize the same development island.
        if (error.code !== 'P2002') throw error;
        record = await prisma.island.findUniqueOrThrow({ where: { id: ISLAND_ID },select:saveFields });
      }
    }
    return Response.json(response(record), { headers });
  } catch (error) {
    console.error('Island load failed:', error.message);
    return Response.json({ error: 'databaseUnavailable' }, { status: 503, headers });
  }
},
async PUT(request) {
  if (!checkIslandRequest(request,true,env())) return Response.json({ error: 'localOnly' }, { status: 403, headers });
  const auth = await session(request,env());
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status, headers });
  let state;
  let revision;
  let accountId;
  try {
    const input = await boundedJson(request.body,100000);
    if(authMode(env())==='accounts'&&input.accountId!==auth.user.id)return Response.json({error:'accountChanged'},{status:409,headers});
    accountId=input.accountId;
    if (!Number.isSafeInteger(input.revision) || input.revision < 0) throw new Error('invalidRevision');
    revision = input.revision;
    state = validateIslandState(input.state);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400, headers });
  }
  try {
    const result = await getPrisma().island.update({ where: { ...(authMode(env())==='accounts'?{ownerId:auth.user.id}:{id:ISLAND_ID}), revision }, data: {
        name: state.name, wood: state.wood, stone: state.stone, playerX: state.player.x, playerZ: state.player.z,
        resourceState: state.resources, buildings: state.buildings, catches: state.catches, pond: state.pond, revision: { increment: 1 },
      },select:saveFields });
    return Response.json({...response(result),...(authMode(env())==='accounts'?{accountId:auth.user.id}:{})}, { headers });
  } catch (error) {
    if (error.code === 'P2025') return Response.json({ error: 'saveConflict' }, { status: 409, headers });
    console.error('Island save failed:', error.message);
    return Response.json({ error: 'databaseUnavailable' }, { status: 503, headers });
  }
}

};
}
