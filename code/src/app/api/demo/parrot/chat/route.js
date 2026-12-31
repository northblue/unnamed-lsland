import { createParrotHandlers, parrotSlot } from '../../../../../lib/parrotChat.js';

export const runtime = 'nodejs';
export const maxDuration = 40;
// Only this route opts into the public text service.
const handlers = createParrotHandlers({demo:true,slot:parrotSlot()});
export const GET = handlers.GET;
export const POST = handlers.POST;
