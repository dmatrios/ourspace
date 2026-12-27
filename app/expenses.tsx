'use client';

import { useEffect, useState } from 'react';
import { periodBounds } from '../lib/finance-plan';
import { MovementHistory } from './movement-history';
import { readMovements, type Client, type Movement, type Scope } from './movement-data';
import type { SheetRequest } from './movement-sheet';

type Tools = 'financePlanning' | 'debtsFunds' | 'shopping' | 'incomeTarget' | 'courier';

export default function Expenses({ client, userId, spaceId, today, initialMonth, scope, onScope, onSheet, onBack, onTools, revision }: {
  initialMonth?: string;
  client: Client; userId: string; spaceId: string | null; today: string; scope: Scope;
  onScope: (value: Scope) => void; onSheet: (value: SheetRequest) => void;
  onBack: () => void; onTools: (tool: Tools) => void; revision: number;
}) {
  const [period, setPeriod] = useState(() => periodBounds(initialMonth ? initialMonth + '-01' : today, 'month'));
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; rows: Movement[] | 'error' }>();
  const key = [userId, spaceId, scope, period.start, period.end].join(':');
  const rows = scope === 'shared' && !spaceId ? [] : result?.key === key ? result.rows : null;
  useEffect(() => {
    if (scope === 'shared' && !spaceId) return;
    let active = true;
    let request = 0;
    const load = () => {
      const current = ++request;
      void readMovements(client, userId, spaceId, scope, period).then(
        data => { if (active && current === request) setResult({ key, rows: data }); },
        () => { if (active && current === request) setResult({ key, rows: 'error' }); },
      );
    };
    const first = window.setTimeout(load, 0);
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, 30000);
    window.addEventListener('focus', load);
    return () => {
      active = false;
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, [client, key, period, scope, spaceId, userId, retry, revision]);

  return <MovementHistory today={today} scope={scope} onScope={onScope} period={period} onPeriod={setPeriod}
    rows={rows} onRetry={() => { setResult(undefined); setRetry(retry + 1); }}
    onOpen={row => onSheet({ row })} onRegister={() => onSheet({ kind: 'expense', scope: scope === 'all' ? 'personal' : scope })}
    onBack={onBack} onTools={onTools} />;
}
