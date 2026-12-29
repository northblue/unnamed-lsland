import {createAccountHandlers} from '../../../lib/accountHandlers';

export const runtime='nodejs';
const handlers=createAccountHandlers();
export const GET=handlers.members;
export const PATCH=handlers.members;
