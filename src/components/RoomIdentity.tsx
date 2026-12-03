import { useState } from 'react';
import { api,errorMessage } from '../api/client';
export function RoomIdentity({roomId,username,onConnected}:{roomId:string;username:string|null;onConnected:()=>void}){
  const [value,setValue]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  return <details><summary>이 방의 아이디 연결</summary><p className="hint">같은 초대 코드+아이디로 재입장할 수 있어요. 비밀번호가 없으며 마감 후 7일에 삭제됩니다.</p><form className="stack-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await api(`/rooms/${roomId}/identity`,{method:'POST',body:{username:username??value}});onConnected();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}}><label>이 방의 아이디<input value={username??value} readOnly={!!username} onChange={e=>setValue(e.target.value)} required pattern="[a-zA-Z0-9_]{4,30}" minLength={4} maxLength={30}/></label><button className="secondary-button" disabled={busy||!!username}>{username?'연결 완료':busy?'연결 중…':'아이디 연결'}</button>{error&&<p className="form-error" role="alert">{error}</p>}</form></details>;
}
