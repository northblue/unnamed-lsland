import {getPrisma} from '../../../lib/prisma';
import {createIslandHandlers} from '../../../lib/islandHandlers';
export const runtime='nodejs';
const handlers=createIslandHandlers({getPrisma});
export const GET=handlers.GET;
export const PUT=handlers.PUT;
