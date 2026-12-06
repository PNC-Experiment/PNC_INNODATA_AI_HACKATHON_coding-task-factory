/**
 * Challenge-specific checks for CTF-2026-001.
 * Terminal liveness must be derived from heartbeat age, not the stored status.
 */
export const CHALLENGE = {
  id: 'CTF-2026-001',
  title: 'Derive terminal liveness from heartbeat freshness',
  limitations: [
    'Liveness is inferred from heartbeat age; it cannot prove the device is reachable right now.',
    'The freshness window is a policy constant, not a measured device property.',
  ],
};

export async function createChecks(ctx) {
  const { api, adminToken, createTerminal, createStudent, login, uniqueSuffix } = ctx;
  const checks = [];
  const add = (definition) => checks.push(definition);

  const suffix = uniqueSuffix();
  const now = Date.now();
  const iso = (ms) => new Date(ms).toISOString();

  await createTerminal({ terminalId: `T_FRESH_${suffix}`, status: 'ONLINE', lastHeartbeat: iso(now - 60_000) });
  await createTerminal({ terminalId: `T_OLD_${suffix}`, status: 'ONLINE', lastHeartbeat: iso(now - 2 * 60 * 60 * 1000) });
  await createTerminal({ terminalId: `T_MID_${suffix}`, status: 'ONLINE', lastHeartbeat: iso(now - 30 * 60 * 1000) });
  await createTerminal({ terminalId: `T_NONE_${suffix}`, status: 'ONLINE', lastHeartbeat: null });
  await createTerminal({ terminalId: `T_FUTURE_${suffix}`, status: 'OFFLINE', lastHeartbeat: iso(now + 60 * 60 * 1000) });
  await createTerminal({ terminalId: `T_FIVE_${suffix}`, status: 'ONLINE', lastHeartbeat: iso(now - 5 * 60 * 1000) });

  const student = await createStudent({
    name: 'Liveness Student',
    rollNo: `LIVE-${suffix}`,
    email: `liveness_${suffix}@example.test`,
  });
  const studentToken = await login('student', student.email, student.password);

  const listTerminals = async (query = '') => {
    const response = await api(`/api/admin/terminals${query}`, { token: adminToken });
    return response;
  };
  const findBySuffix = (response, prefix) =>
    (response.json?.data ?? []).find((row) => String(row.terminalId ?? '').startsWith(prefix));
  const fail = (message, actual) => ({ passed: false, expected: 'see challenge requirements', actual: actual ?? message, detail: message });
  const ok = (actual, detail = '') => ({ passed: true, expected: 'behaviour required by the task', actual, detail });

  add({
    id: 'A1', category: 'acceptance', name: 'Terminal rows expose derived liveness fields and preserve stored status', criteria: ['AC1'],
    expected: 'effectiveStatus, heartbeatAgeSeconds, isStale, reportedStatus, staleAfterMinutes present',
    run: async () => {
      const response = await listTerminals();
      if (response.status !== 200) return fail(`expected HTTP 200, got ${response.status}`, response.text.slice(0, 200));
      const row = findBySuffix(response, `T_FRESH_${suffix}`);
      if (!row) return fail('fresh terminal missing from response');
      const required = ['effectiveStatus', 'heartbeatAgeSeconds', 'isStale', 'reportedStatus', 'staleAfterMinutes'];
      const missing = required.filter((field) => !(field in row));
      if (missing.length) return fail(`missing derived fields: ${missing.join(', ')}`, JSON.stringify(Object.keys(row)));
      if (row.reportedStatus !== 'ONLINE') return fail('reportedStatus must preserve the stored status');
      return ok(`fields=${required.join(',')}`);
    },
  });

  add({
    id: 'A2', category: 'acceptance', name: 'Fresh heartbeat is ONLINE and not stale', criteria: ['AC1'],
    expected: 'effectiveStatus=ONLINE, isStale=false, age < 600',
    run: async () => {
      const response = await listTerminals();
      const row = findBySuffix(response, `T_FRESH_${suffix}`);
      if (!row) return fail('fresh terminal missing');
      const good = row.effectiveStatus === 'ONLINE' && row.isStale === false && Number(row.heartbeatAgeSeconds) < 600;
      return good ? ok(`status=${row.effectiveStatus} age=${row.heartbeatAgeSeconds}`) : fail('fresh heartbeat not reported ONLINE/fresh', JSON.stringify(row));
    },
  });

  add({
    id: 'A3', category: 'acceptance', name: 'Two-hour-old heartbeat is OFFLINE and stale', criteria: ['AC2'],
    expected: 'effectiveStatus=OFFLINE, isStale=true',
    run: async () => {
      const row = findBySuffix(await listTerminals(), `T_OLD_${suffix}`);
      if (!row) return fail('old terminal missing');
      const good = row.effectiveStatus === 'OFFLINE' && row.isStale === true && Number(row.heartbeatAgeSeconds) >= 7000;
      return good ? ok(`status=${row.effectiveStatus} age=${row.heartbeatAgeSeconds}`) : fail('old heartbeat not reported OFFLINE/stale', JSON.stringify(row));
    },
  });

  add({
    id: 'A4', category: 'acceptance', name: 'Thirty-minute-old heartbeat is STALE, never ONLINE', criteria: ['AC2'],
    expected: 'effectiveStatus=STALE, isStale=true',
    run: async () => {
      const row = findBySuffix(await listTerminals(), `T_MID_${suffix}`);
      if (!row) return fail('mid terminal missing');
      const good = row.effectiveStatus === 'STALE' && row.isStale === true;
      return good ? ok(`status=${row.effectiveStatus}`) : fail('stale heartbeat not reported STALE', JSON.stringify(row));
    },
  });

  add({
    id: 'A5', category: 'acceptance', name: 'Never-seen terminal is UNKNOWN with null age', criteria: ['AC3'],
    expected: 'effectiveStatus=UNKNOWN, heartbeatAgeSeconds=null, isStale=true',
    run: async () => {
      const row = findBySuffix(await listTerminals(), `T_NONE_${suffix}`);
      if (!row) return fail('no-heartbeat terminal missing');
      const good = row.effectiveStatus === 'UNKNOWN' && row.heartbeatAgeSeconds === null && row.isStale === true;
      return good ? ok('UNKNOWN/null/true') : fail('missing heartbeat not handled as UNKNOWN', JSON.stringify(row));
    },
  });

  add({
    id: 'A6', category: 'acceptance', name: 'Future heartbeat is clamped to age 0 and ONLINE', criteria: ['AC4'],
    expected: 'heartbeatAgeSeconds=0, effectiveStatus=ONLINE',
    run: async () => {
      const row = findBySuffix(await listTerminals(), `T_FUTURE_${suffix}`);
      if (!row) return fail('future terminal missing');
      const good = row.heartbeatAgeSeconds === 0 && row.effectiveStatus === 'ONLINE';
      return good ? ok('age=0 ONLINE') : fail('future timestamp not clamped', JSON.stringify(row));
    },
  });

  add({
    id: 'A7', category: 'acceptance', name: 'staleAfterMinutes query narrows the freshness window', criteria: ['AC5'],
    expected: 'default ONLINE for 5 min old; STALE with staleAfterMinutes=1',
    run: async () => {
      const defaultRow = findBySuffix(await listTerminals(), `T_FIVE_${suffix}`);
      const narrowed = await listTerminals('?staleAfterMinutes=1');
      const narrowedRow = findBySuffix(narrowed, `T_FIVE_${suffix}`);
      if (!defaultRow || !narrowedRow) return fail('five-minute terminal missing');
      const good = defaultRow.effectiveStatus === 'ONLINE' && narrowedRow.effectiveStatus === 'STALE' && narrowedRow.staleAfterMinutes === 1;
      return good ? ok(`default=${defaultRow.effectiveStatus} narrowed=${narrowedRow.effectiveStatus}`) : fail('window override not applied', JSON.stringify({ defaultRow, narrowedRow }));
    },
  });

  add({
    id: 'E1', category: 'edge', name: 'Non-numeric staleAfterMinutes is rejected', criteria: ['AC5'],
    expected: 'HTTP 400',
    run: async () => {
      const response = await listTerminals('?staleAfterMinutes=abc');
      return response.status === 400 ? ok('400') : fail(`expected 400, got ${response.status}`, response.text.slice(0, 120));
    },
  });

  add({
    id: 'E2', category: 'edge', name: 'Out-of-range staleAfterMinutes is rejected', criteria: ['AC5'],
    expected: 'HTTP 400 for 0 and 1441',
    run: async () => {
      const zero = await listTerminals('?staleAfterMinutes=0');
      const high = await listTerminals('?staleAfterMinutes=1441');
      return zero.status === 400 && high.status === 400 ? ok('400/400') : fail(`expected 400/400, got ${zero.status}/${high.status}`);
    },
  });

  add({
    id: 'S1', category: 'security', name: 'Unauthenticated request is denied', criteria: ['AC6'],
    expected: 'HTTP 401',
    run: async () => {
      const response = await api('/api/admin/terminals');
      return response.status === 401 ? ok('401') : fail(`expected 401, got ${response.status}`);
    },
  });

  add({
    id: 'S2', category: 'security', name: 'Non-admin principal is denied', criteria: ['AC6'],
    expected: 'HTTP 403',
    run: async () => {
      const response = await api('/api/admin/terminals', { token: studentToken });
      return response.status === 403 ? ok('403') : fail(`expected 403, got ${response.status}`, response.text.slice(0, 120));
    },
  });

  add({
    id: 'R1', category: 'regression', name: 'Health endpoint still works', expected: 'HTTP 200',
    run: async () => {
      const response = await api('/health');
      return response.status === 200 ? ok('200') : fail(`expected 200, got ${response.status}`);
    },
  });

  add({
    id: 'R2', category: 'regression', name: 'Admin dashboard still works', expected: 'HTTP 200',
    run: async () => {
      const response = await api('/api/admin/dashboard-stats', { token: adminToken });
      return response.status === 200 ? ok('200') : fail(`expected 200, got ${response.status}`, response.text.slice(0, 120));
    },
  });

  add({
    id: 'R3', category: 'regression', name: 'Student list endpoint still returns an array', expected: 'HTTP 200 with data array',
    run: async () => {
      const response = await api('/api/admin/students', { token: adminToken });
      const good = response.status === 200 && Array.isArray(response.json?.data);
      return good ? ok('200 array') : fail(`unexpected response ${response.status}`, response.text.slice(0, 120));
    },
  });

  return checks;
}
