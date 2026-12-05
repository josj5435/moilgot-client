import type { ReactNode } from 'react';
import { PinIcon } from './Brand';

export function EntryHeading({ children }: { children: ReactNode }) {
  return <header className="entry-heading">
    <span className="entry-pin"><PinIcon /></span>
    <div>{children}</div>
  </header>;
}
