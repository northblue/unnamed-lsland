import { createParrotHandlers, parrotSlot } from '../../../../lib/parrotChat.js';
export const runtime='nodejs';
export const maxDuration=90;
const handlers=createParrotHandlers({slot:parrotSlot()});
export const GET=handlers.GET;
export const POST=handlers.POST;
