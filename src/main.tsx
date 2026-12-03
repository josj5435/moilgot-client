import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { App } from './App';
import './styles.css';
import './places.css';
import { AuthProvider } from './auth';
const CreateRoom = lazy(() => import('./pages/CreateRoom').then((module) => ({ default: module.CreateRoom })));
const JoinRoom = lazy(() => import('./pages/JoinRoom').then((module) => ({ default: module.JoinRoom })));
const RoomPage = lazy(() => import('./pages/RoomPage').then((module) => ({ default: module.RoomPage })));
const RoomSettingsPage = lazy(() => import('./pages/RoomSettingsPage').then((module) => ({ default: module.RoomSettingsPage })));
const MyRooms=lazy(()=>import('./pages/MyRooms').then(module=>({default:module.MyRooms})));
const AuthCallback = lazy(() => import('./pages/AuthCallback').then(module => ({ default: module.AuthCallback })));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider><Suspense fallback={<main className="not-found" role="status">화면을 불러오는 중…</main>}><Routes>
        <Route path="/" element={<App />} />
        <Route path="/my-rooms" element={<MyRooms/>}/>
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/rooms/new" element={<CreateRoom />} />
        <Route path="/join" element={<JoinRoom />} />
        <Route path="/join/:code" element={<JoinRoom />} />
        <Route path="/rooms/:roomId" element={<RoomPage />} />
        <Route path="/rooms/:roomId/settings" element={<RoomSettingsPage />} />
        <Route path="*" element={<main className="not-found"><h1>페이지를 찾을 수 없어요</h1><Link to="/">처음으로 돌아가기</Link></main>} />
      </Routes></Suspense></AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
