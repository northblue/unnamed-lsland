'use client';
import {useEffect,useState} from 'react';
import {messages} from '../game/messages';
export default function InviteJoin({emailLogin=false}){
  const [email,setEmail]=useState('');

  const [language,setLanguage]=useState('zh'),[token,setToken]=useState(''),[username,setUsername]=useState(''),[name,setName]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false);
  const text=messages[language].accounts;
  const mail=messages[language].emailLogin;
  useEffect(()=>{const value=window.location.hash.slice(1);if(value){setToken(value);window.history.replaceState(null,'','/join');}try{if(localStorage.getItem('unnamed-island-language')==='en')setLanguage('en');}catch{}},[]);
  async function submit(event){event.preventDefault();setBusy(true);setError('');try{
    const response=await fetch('/api/invitations/redeem',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,username,name,...(emailLogin?{email}:{password})})});const data=await response.json();
    if(!response.ok)throw new Error(data.error||'authUnavailable');setPassword('');setToken('');setDone(true);
  }catch(e){setError(e.message);}finally{setBusy(false);}}
  return <main className="login-shell"><section className="login-card">
    <nav className="login-languages"><button onClick={()=>setLanguage('zh')}>{messages[language].auth.zhLabel}</button><button onClick={()=>setLanguage('en')}>{messages[language].auth.enLabel}</button></nav>
    <h1>{text.joinTitle}</h1><p>{emailLogin ? (done ? mail.joined : mail.joinNote) : (done ? text.joined : text.joinNote)}</p>
    {done?<a href="/login">{text.signIn}</a>:<form onSubmit={submit}>
      <label htmlFor="invite-token">{text.inviteCode}</label><input id="invite-token" type="password" autoComplete="off" required maxLength={43} value={token} onChange={e=>setToken(e.target.value)} disabled={busy}/>
      <label htmlFor="join-username">{text.username}</label><input id="join-username" autoComplete="username" required minLength={3} maxLength={30} pattern="[a-zA-Z0-9_.]{3,30}" value={username} onChange={e=>setUsername(e.target.value)} disabled={busy}/>
      <label htmlFor="join-name">{text.name}</label><input id="join-name" autoComplete="nickname" required maxLength={40} value={name} onChange={e=>setName(e.target.value)} disabled={busy}/>
      {emailLogin ? <>
        <label htmlFor="join-email">{mail.email}</label>
        <input id="join-email" type="email" autoComplete="email" required maxLength={254}
          value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/>
      </> : <>
      <label htmlFor="join-password">{text.password}</label><input id="join-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/>
      </>}
      {error&&<p role="alert">{(emailLogin && mail.errors[error]) || text.errors[error] || text.errors.authUnavailable}</p>}
      <button className="login-submit" disabled={busy}>{busy?text.working:text.join}</button>
    </form>}
  </section></main>;
}
