import { getPrisma } from '../../../lib/prisma';
import { authSettings, sessionStatus } from '../../../lib/sharedAuth';
import { checkIslandRequest } from '../../../lib/requestAccess';
import { checkLocalRequest } from '../../../lib/localRequest';
import {authMode} from '../../../lib/authMode';
import {requestSession} from '../../../lib/requestSession';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

export async function GET(request) {
  if (!checkIslandRequest(request)) return Response.json({ status: 'unavailable' }, { status: 403, headers });
  try {
    const mode=authMode();
    if(mode==='shared')authSettings();
    if (!checkLocalRequest(request) && !(await requestSession(request)).ok) return Response.json({ status: 'unavailable' }, { status: 401, headers });
    // Check schema availability without creating or changing an island.
    await getPrisma().island.findFirst({ select: { id: true } });
    if(mode==='accounts'&&!await getPrisma().authSetup.findUnique({where:{id:'owner-bootstrap'}}))throw new Error('Owner setup missing');
    return Response.json({ status: 'ok' }, { headers });
  } catch {
    return Response.json({ status: 'unavailable' }, { status: 503, headers });
  }
}
