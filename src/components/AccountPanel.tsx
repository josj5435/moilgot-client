import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../auth';

export function AccountPanel({code,allowRegister=true}:{code:string;allowRegister?:boolean}) {
  const {refresh}=useAuth(),navigate=useNavigate();
  const [mode,setMode]=useState<'login'|'register'>('login');
  const [username,setUsername]=useState(''),[nickname,setNickname]=useState('');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(event:FormEvent){
    event.preventDefault();setBusy(true);setError('');
    try{
      const result=await api<{roomId:string}>(mode==='register'?'/auth/accounts':'/auth/login',{
        method:'POST',body:{code,username,...(mode==='register'?{nickname}:{})}});
      await refresh();navigate(`/rooms/${result.roomId}`);
    }catch(error){setError(errorMessage(error));}finally{setBusy(false);}
  }
  return <section className="account-panel" aria-label="방별 아이디 입장">
    <h2>이 방의 아이디로 입장해요</h2>
    <p className="hint">비밀번호가 없습니다. 아이디를 아는 사람도 같은 기록에 접근할 수 있어요. 이 방의 마감 후 7일에 아이디와 연결 세션을 삭제합니다.</p>
    {allowRegister&&<div className="segmented"><button type="button" aria-pressed={mode==='login'} onClick={()=>{setMode('login');setError('');}}>기존 아이디 로그인</button><button type="button" aria-pressed={mode==='register'} onClick={()=>{setMode('register');setError('');}}>처음 참여하기</button></div>}
    <form className="stack-form" onSubmit={submit}>
      <label>이 방의 아이디<input value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" pattern="[a-zA-Z0-9_]{4,30}" minLength={4} maxLength={30} required placeholder="영문·숫자·밑줄 4~30자" /></label>
      {mode==='register'&&allowRegister&&<label>최초 닉네임<input value={nickname} onChange={e=>setNickname(e.target.value)} minLength={2} maxLength={20} required placeholder="2~20자, 이후 변경 불가" /></label>}
      {error&&<p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" disabled={busy}>{busy?'확인 중…':mode==='register'?'아이디 등록하고 참여':'아이디로 다시 입장'}</button>
    </form>
  </section>;
}
