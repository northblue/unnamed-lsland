import { createParrotHandlers } from '../../../../lib/parrotChat.js';
export const runtime='nodejs';
export const maxDuration=90;
const handlers=createParrotHandlers();
export const GET=handlers.GET;
export const POST=handlers.POST;
