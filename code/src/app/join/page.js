import InviteJoin from '../../components/InviteJoin';
import { authMode, accountLogin } from '../../lib/authMode';

export const dynamic = 'force-dynamic';
export default function JoinPage() {
  return <InviteJoin emailLogin={authMode() === 'accounts' && accountLogin() === 'email'} />;
}
