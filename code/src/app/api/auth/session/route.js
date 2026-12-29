import { checkIslandRequest } from '../../../../lib/requestAccess';
import { checkLocalRequest } from '../../../../lib/localRequest';
import { requestSession } from '../../../../lib/requestSession';
import {authMode,accountLogin} from '../../../../lib/authMode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!checkIslandRequest(request)) return Response.json({ error: 'localOnly' }, { status: 403, headers });
  const status = await requestSession(request);
  if (status.status === 503) return Response.json({ error: status.error }, { status: 503, headers });
  const mode=authMode();
  // Only signal the type of test mailbox. Never include its path or contents.
  const preview = mode==='accounts' && accountLogin()==='email' && checkLocalRequest(request) && process.env.ISLAND_PREVIEW_INBOX;
  return Response.json({ enabled: status.enabled, authenticated: status.ok, mode,
    ...(preview ? { previewInbox: process.env.ISLAND_PREVIEW_LOCAL_OWNER==='1' ? 'local' : 'temporary' } : {}),
    ...(mode==='accounts'?{login:accountLogin()}:{}), ...(status.ok&&status.user?{user:status.user}:{}) }, { headers });
}
