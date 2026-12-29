import {createAccountHandlers} from '../../../lib/accountHandlers';
export const runtime='nodejs';
const handlers=createAccountHandlers();
export const GET=handlers.invitations;
export const POST=handlers.invitations;
export const DELETE=handlers.invitations;
