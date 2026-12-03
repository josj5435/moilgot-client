import { useCallback,useEffect,useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api,errorMessage } from '../api/client';
import { useAuth } from '../auth';
import { GoogleButton } from './GoogleButton';

type LegacyRoom={id:string;title:string;code:string;username:string|null};
export function LegacyIdentities(){
  const {user,refresh}=useAuth(),navigate=useNavigate();
  const [rooms,setRooms]=useState<LegacyRoom[]>([]),[names,setNames]=useState<Record<string,string>>({});
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const load=useCallback(async()=>{const result=await api<{rooms:LegacyRoom[]}>('/me/legacy-rooms');setRooms(result.rooms);},[]);
  useEffect(()=>{if(user?.authMethod==='GUEST_LEGACY')void load().catch(e=>setError(errorMessage(e)));},[user?.authMethod,load]);
  if(user?.authMethod!=='GUEST_LEGACY')return null;
  async function connect(room:LegacyRoom){
    setBusy(true);setError('');
    try{const result=await api<{roomId:string;remainingRooms:number}>(`/rooms/${room.id}/identity`,{method:'POST',body:{username:room.username??names[room.id]??''}});
      await refresh();if(result.remainingRooms===0)navigate(`/rooms/${result.roomId}`);else await load();
    }catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  return <section className="form-card compact-card"><h2>기존 참여 기록에 아이디를 연결해요</h2><p className="hint">참여 중인 각 관대 방의 아이디를 연결하면 닉네임·추천·투표를 유지합니다. 모두 연결한 뒤 마지막 방으로 입장하며, 다른 방은 코드+아이디로 다시 찾을 수 있어요. 이전 아이디 계정은 같은 아이디를 옮겨 두었습니다.</p>
    {rooms.map(r=><form key={r.id} className="stack-form legacy-room" onSubmit={e=>{e.preventDefault();void connect(r);}}><strong>{r.title} · {r.code}</strong><label>이 방의 아이디<input value={r.username??names[r.id]??''} readOnly={!!r.username} onChange={e=>setNames({...names,[r.id]:e.target.value})} pattern="[a-zA-Z0-9_]{4,30}" required minLength={4} maxLength={30}/></label><button disabled={busy} className="secondary-button">아이디 연결·입장 준비</button></form>)}
    <p className="hint">엄격 방의 기록은 구글 계정을 연결해 이어갈 수 있어요. 현재 세션을 잃기 전에 연결해 주세요.</p><GoogleButton link/>
    {error&&<p className="form-error" role="alert">{error}</p>}
  </section>;
}
