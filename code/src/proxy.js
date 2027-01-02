import { NextResponse } from 'next/server';
import { checkIslandRequest, requestOrigin, publicHttpsRedirect } from './lib/requestAccess';
import { checkLocalRequest } from './lib/localRequest';
import { sessionStatus } from './lib/sharedAuth';
import {authMode,accountLogin,accountCookiePrefix} from './lib/authMode';
import { PERSONAL_LAGOON } from './lib/islandViews';

const headers = { 'Cache-Control': 'private, no-store' };

export function proxy(request) {
  const path = request.nextUrl.pathname;
  const lagoon = path === '/' && request.nextUrl.searchParams.get('view') === 'lagoon';
  if (!checkIslandRequest(request)) return NextResponse.json({ error: 'localOnly' }, { status: 403, headers });
  const https = publicHttpsRedirect(request);
  if (https) return NextResponse.redirect(https, 308);
  let mode;try{mode=authMode();}catch{return NextResponse.json({error:'authUnavailable'},{status:503,headers});}
  if (path === '/api/demo/parrot/chat') {
    const response = NextResponse.next();
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
  const publicDemo = ['/demo', '/demo/lagoon', '/water-preview', '/water-preview/icon.svg'].includes(path) ||
    path.startsWith('/models/') || path.startsWith('/textures/');
  if (publicDemo) {
    const response=NextResponse.next();response.headers.set('Cache-Control','public, max-age=300');return response;
  }
  // Personal sessions are checked in each private API, including ownership. Pages
  // contain no private data; a forged cookie cannot grant any API permission.
  if(mode==='accounts'){
    const privatePage=['/','/members','/fish-preview'].includes(path);
    const cookieName=accountCookiePrefix(accountLogin())+'.session_token=';
    const cookiePresent=(request.headers.get('cookie')||'').split(';').some(value=>value.trim().replace(/^__Secure-/,'').startsWith(cookieName));
    if (privatePage && !cookiePresent) {
      const url = new URL('/login', requestOrigin(request));
      if (path !== '/') url.searchParams.set('next', path);
      if (lagoon) url.searchParams.set('next', PERSONAL_LAGOON);
      return NextResponse.redirect(url);
    }
    const response=NextResponse.next();response.headers.set('Cache-Control','private, no-store');return response;
  }
  if (path === '/api/health' && checkLocalRequest(request)) return NextResponse.next();
  const auth = sessionStatus(request);
  const open = path === '/login' || ['/api/auth/login', '/api/auth/logout', '/api/auth/session'].includes(path);
  if (open) {
    if (path === '/login' && !auth.enabled) return NextResponse.redirect(new URL('/', requestOrigin(request)));
    const response = NextResponse.next(); response.headers.set('Cache-Control', 'private, no-store'); return response;
  }
  if (!auth.ok) {
    if (auth.status === 503 || path.startsWith('/api/')) return NextResponse.json({ error: auth.error }, { status: auth.status, headers });
    const url = new URL('/login', requestOrigin(request));
    if (path === '/fish-preview') url.searchParams.set('next', '/fish-preview');
    if (lagoon) url.searchParams.set('next', PERSONAL_LAGOON);
    return NextResponse.redirect(url);
  }
  const response = NextResponse.next(); response.headers.set('Cache-Control', 'private, no-store');
  if (requestOrigin(request).startsWith('https:')) response.headers.set('Strict-Transport-Security', 'max-age=31536000');
  return response;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
