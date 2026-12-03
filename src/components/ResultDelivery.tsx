import { useCallback, useEffect, useState } from 'react';
import { api, downloadReport, errorMessage } from '../api/client';
import type { ResultDelivery as DeliveryData } from '../api/client';
import { formatDate } from './RoomFields';

const labels: Record<DeliveryData['status'], string> = {
  NOT_READY: '결과 확정 중', PENDING: '발송 대기', PROCESSING: '발송 중', RETRY_WAIT: '다시 발송할 예정',
  SENT: '발송 완료', FAILED: '발송 실패', EXPIRED: '보존 기간 종료',
};

export function ResultDelivery({ roomId }: { roomId: string }) {
  const [delivery, setDelivery] = useState<DeliveryData | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [downloading, setDownloading] = useState(false), [retrying, setRetrying] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    const value = await api<DeliveryData>(`/rooms/${roomId}/mail`, { signal });
    if (!signal?.aborted) setDelivery(value);
  }, [roomId]);
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    const refresh = async () => {
      if (running) return;
      running = true;
      try { await load(controller.signal); if (!controller.signal.aborted) setError(''); }
      catch (reason) { if (!controller.signal.aborted) setError(errorMessage(reason)); }
      finally { running = false; }
    };
    void refresh();
    const interval = window.setInterval(() => { if (!document.hidden) void refresh(); }, 5000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [load]);
  async function download() {
    setDownloading(true); setError(''); setNotice('');
    try { await downloadReport(roomId); setNotice('결과 Excel 파일을 내려받았어요.'); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setDownloading(false); }
  }
  async function retry() {
    setRetrying(true); setError(''); setNotice('');
    try { await api(`/rooms/${roomId}/mail/retry`, { method: 'POST' }); await load(); setNotice('이메일 발송을 다시 요청했어요.'); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setRetrying(false); }
  }
  return <section className="result-delivery" aria-label="결과 파일과 이메일">
    <div className="result-delivery-heading"><h2>결과 파일·이메일</h2><button className="primary-button" disabled={downloading} onClick={() => void download()}>{downloading ? '파일 준비 중…' : 'Excel 다운로드'}</button></div>
    <p className="hint">마감 후 7일 동안 생성자 로그인으로 결과 파일을 내려받을 수 있어요.</p>
    {delivery && <div className="result-mail-status"><strong className={`mail-state mail-state-${delivery.status.toLowerCase()}`} role="status">{labels[delivery.status]}</strong>
      {delivery.recipient && <p>받는 주소 <span>{delivery.recipient}</span></p>}
      {!delivery.configured && delivery.status !== 'SENT' && <p className="hint">이메일 발송 설정이 아직 준비되지 않았어요. 결과 파일을 먼저 내려받을 수 있습니다.</p>}
      {delivery.status === 'SENT' && <p className="hint">{delivery.sentAt && `${formatDate(delivery.sentAt)} · `}메일 서버가 발송을 수락했어요. 받은편지함과 스팸함을 확인해 주세요.</p>}
      {delivery.status === 'RETRY_WAIT' && delivery.nextAttemptAt && <p className="hint">{formatDate(delivery.nextAttemptAt)} 이후 자동으로 다시 시도합니다.</p>}
      {delivery.status === 'FAILED' && <p className="hint">{delivery.errorMessage ?? '이메일을 보내지 못했어요. 결과 파일을 내려받아 주세요.'}</p>}
      {delivery.canRetry && <button className="secondary-button" disabled={retrying} onClick={() => void retry()}>{retrying ? '요청 중…' : '이메일 발송 재시도'}</button>}
    </div>}
    {notice && <p className="success-message" role="status">{notice}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
