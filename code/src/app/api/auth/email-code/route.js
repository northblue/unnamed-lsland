import { createAccountHandlers } from '../../../../lib/accountHandlers';

export const runtime = 'nodejs';
export const POST = createAccountHandlers().sendCode;
