export const isPlayerRole = role => role === 'member' || role === 'advanced';
export const isAccountRole = role => role === 'owner' || isPlayerRole(role);

export function authMode(env=process.env) {
  const mode=env.ISLAND_AUTH_MODE || 'shared';
  if(!['shared','accounts'].includes(mode))throw new Error('authUnavailable');
  return mode;
}

export function accountLogin(env = process.env) {
  const login = env.ISLAND_ACCOUNT_LOGIN || 'password';
  if (!['password', 'email'].includes(login)) throw new Error('authUnavailable');
  return login;
}

export function accountCookiePrefix(login) {
  return login==='email' ? 'island-email' : 'island-identity';
}
