'use client';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import { holdText, relAge, fmtDateTime } from '../lib/ops';

/** A ticking clock local to the component that needs it (countdown, age). */
export function useNow(interval) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval || 1000);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

export function Age({ iso }) {
  const now = useNow(30000);
  return (
    <span className="row-age" data-created-at={iso || ''} title={iso ? 'Created ' + fmtDateTime(iso) : ''}>
      {relAge(iso, now)}
    </span>
  );
}

export function HoldCd({ hold }) {
  const now = useNow(1000);
  if (!hold) {
    return <span className="hold-cd"><Icon name="clock" /><span>Hold open</span></span>;
  }
  const diff = hold.ms - now;
  const expired = diff <= 0;
  return (
    <span className={'hold-cd' + (expired ? ' is-expired' : '')} title={expired ? 'Hold window elapsed ' + fmtDateTime(hold.iso) : 'Hold window expires ' + fmtDateTime(hold.iso) + ' (' + holdText(hold.ms, 'short', now) + ' left)'}>
      <Icon name="clock" />
      <span>{holdText(hold.ms, 'compact', now)}</span>
    </span>
  );
}
