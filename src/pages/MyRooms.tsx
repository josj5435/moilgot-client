import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import { api,errorMessage } from '../api/client';
import { useAuth } from '../auth';
import { Layout } from '../components/Layout';
import { GoogleButton } from '../components/GoogleButton';
import { LegacyIdentities } from '../components/LegacyIdentities';
import { formatDate } from '../components/RoomFields';
type MyRoom={id:string;title:string;status:'OPEN'|'CLOSED';role:'OWNER'|'PARTICIPANT';expiresAt:string};
export function MyRooms(){
  const {user,loading}=useAuth();const [rooms,setRooms]=useState<MyRoom[]>([]),[error,setError]=useState(''),[fetching,setFetching]=useState(false);
  useEffect(()=>{setRooms([]);if(user?.authMethod!=='GOOGLE')return;const ctrl=new AbortController();setFetching(true);setError('');
    api<{rooms:MyRoom[]}>('/me/rooms',{signal:ctrl.signal}).then(r=>setRooms(r.rooms)).catch(e=>{if(!ctrl.signal.aborted)setError(errorMessage(e));}).finally(()=>{if(!ctrl.signal.aborted)setFetching(false);});
    return()=>ctrl.abort();},[user?.id,user?.authMethod]);
  return <Layout><div className="flow-heading"><h1>내 모임 보기</h1><p>구글 로그인으로 참여한 엄격 방을 다시 찾아요. 마감된 방은 개최자에게만 7일 동안 표시합니다.</p></div>
    <LegacyIdentities/>{loading||fetching?<p role="status">모임을 확인하고 있어요…</p>:user?.authMethod!=='GOOGLE'?<section className="form-card compact-card">{user?.authMethod!=='GUEST_LEGACY'&&<GoogleButton/>}<p className="hint">관대 방은 <Link to="/join">초대 코드와 방별 아이디</Link>로 입장해 주세요.</p></section>:!error&&<section className="form-card">{rooms.length?rooms.map(r=><article className="my-room" key={r.id}><h2>{r.title}</h2><p>{r.role==='OWNER'?'개최자':'참여자'} · {r.status==='OPEN'?'진행 중':'마감'} · {formatDate(r.expiresAt)}</p><Link className="secondary-button" to={`/rooms/${r.id}`}>{r.status==='OPEN'?'모임 입장':'결과 보기'}</Link></article>):<p>참여한 엄격 방이 없어요. 처음 참여할 때는 초대 코드나 링크로 입장해 주세요.</p>}</section>}
    {error&&<p role="alert" className="form-error">{error}</p>}</Layout>;
}
