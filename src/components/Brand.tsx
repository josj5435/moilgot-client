import { Link } from 'react-router-dom';

export function PinIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 21s7-6 7-12A7 7 0 0 0 5 9c0 6 7 12 7 12Z" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="12" cy="9" r="2.4" stroke="currentColor" strokeWidth="1.8" />
  </svg>;
}

export function Brand() {
  return <Link className="brand" to="/" aria-label="모일곳 홈">
    <span className="brand-icon"><PinIcon /></span>모일곳<span className="brand-en">MOILGOT</span>
  </Link>;
}
