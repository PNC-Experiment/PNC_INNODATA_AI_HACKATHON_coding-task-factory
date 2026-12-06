/**
 * Challenge-specific checks for CTF-2026-004.
 * The student roster endpoint gains literal search and bounded pagination while
 * preserving its legacy response shape when unused.
 */
export const CHALLENGE = {
  id: 'CTF-2026-004',
  title: 'Student roster search and bounded pagination',
  limitations: [
    'Filtering is exercised over the admin roster endpoint only.',
    'Sort order is the repository default (name ASC); the checks do not impose a new order.',
  ],
};

export async function createChecks(ctx) {
  const { api, adminToken, createStudent, login, uniqueSuffix } = ctx;
  const checks = [];
  const add = (definition) => checks.push(definition);
  const suffix = uniqueSuffix();

  const seeded = [];
  const people = [
    ['Alpha One', 'ROLL-A-1', 'alpha'],
    ['Beta Two', 'ROLL-B-2', 'beta'],
    ['Gamma Three', 'ROLL-C-3', 'gamma'],
    ['Delta Four', 'ROLL-D-4', 'delta'],
    ['Epsilon Five', 'ROLL-E-5', 'epsilon'],
  ];
  for (const [name, roll, key] of people) {
    seeded.push(await createStudent({ name: `${name} ${suffix}`, rollNo: `${roll}-${suffix}`, email: `${key}_${suffix}@example.test` }));
  }
  const percent = await createStudent({
    name: `Percent%Student ${suffix}`,
    rollNo: `ROLL-P-6-${suffix}`,
    email: `percent_${suffix}@example.test`,
  });
  const total = seeded.length + 1;

  const normal = seeded[0];
  const studentToken = await login('student', normal.email, normal.password);

  const list = (query = '') => api(`/api/admin/students${query}`, { token: adminToken });

  const fail = (message, actual) => ({ passed: false, expected: 'see challenge requirements', actual: actual ?? message, detail: message });
  const ok = (actual, detail = '') => ({ passed: true, expected: 'behaviour required by the task', actual, detail });

  add({
    id: 'A1', category: 'acceptance', name: 'Search filters by partial name case-insensitively', criteria: ['AC1'],
    expected: 'one matching row',
    run: async () => {
      const response = await list(`?search=${encodeURIComponent('alpha')}`);
      const rows = response.json?.data;
      const good = response.status === 200 && Array.isArray(rows) && rows.length === 1 && String(rows[0].name).includes('Alpha One');
      return good ? ok(`rows=${rows?.length}`) : fail('name search did not filter', JSON.stringify({ status: response.status, count: rows?.length }));
    },
  });

  add({
    id: 'A2', category: 'acceptance', name: 'Search matches roll numbers', criteria: ['AC1'],
    expected: 'one matching row',
    run: async () => {
      const response = await list(`?search=${encodeURIComponent(`ROLL-B-2-${suffix}`)}`);
      const rows = response.json?.data;
      const good = Array.isArray(rows) && rows.length === 1 && String(rows[0].rollNo).startsWith('ROLL-B-2');
      return good ? ok('roll matched') : fail('roll search did not filter', JSON.stringify({ count: rows?.length }));
    },
  });

  add({
    id: 'A3', category: 'acceptance', name: 'Search matches e-mail addresses', criteria: ['AC1'],
    expected: 'one matching row',
    run: async () => {
      const response = await list(`?search=${encodeURIComponent(`gamma_${suffix}@`)}`);
      const rows = response.json?.data;
      const good = Array.isArray(rows) && rows.length === 1 && String(rows[0].email).startsWith('gamma_');
      return good ? ok('email matched') : fail('email search did not filter', JSON.stringify({ count: rows?.length }));
    },
  });

  add({
    id: 'A4', category: 'acceptance', name: 'Pagination returns a bounded page and metadata', criteria: ['AC2'],
    expected: `page 2 / limit 2 / total ${total} / totalPages 3`,
    run: async () => {
      const response = await list('?limit=2&page=2');
      const rows = response.json?.data;
      const pagination = response.json?.pagination;
      const good = Array.isArray(rows) && rows.length === 2 &&
        pagination?.page === 2 && pagination?.limit === 2 &&
        pagination?.total === total && pagination?.totalPages === Math.ceil(total / 2);
      return good ? ok(JSON.stringify(pagination)) : fail('pagination metadata incorrect', JSON.stringify({ count: rows?.length, pagination }));
    },
  });

  add({
    id: 'A5', category: 'acceptance', name: 'LIKE wildcards in search are matched literally', criteria: ['AC3'],
    expected: 'only the student whose name contains a literal %',
    run: async () => {
      const response = await list(`?search=${encodeURIComponent('%')}`);
      const rows = response.json?.data;
      const good = Array.isArray(rows) && rows.length === 1 && String(rows[0].studentId) === percent.studentId;
      return good ? ok('literal wildcard handling') : fail('wildcard was interpreted instead of matched literally', JSON.stringify({ count: rows?.length }));
    },
  });

  add({
    id: 'A6', category: 'acceptance', name: 'page without limit is rejected', criteria: ['AC2'],
    expected: 'HTTP 400',
    run: async () => {
      const response = await list('?page=2');
      return response.status === 400 ? ok('400') : fail(`expected 400, got ${response.status}`);
    },
  });

  add({
    id: 'E1', category: 'edge', name: 'Out-of-range and non-numeric paging values are rejected', criteria: ['AC2'],
    expected: 'HTTP 400 for limit=0, limit=101, limit=abc, page=0',
    run: async () => {
      const responses = await Promise.all(['?limit=0', '?limit=101', '?limit=abc', '?limit=2&page=0'].map((query) => list(query)));
      const statuses = responses.map((response) => response.status);
      return statuses.every((status) => status === 400) ? ok(statuses.join(',')) : fail('not all invalid values rejected', statuses.join(','));
    },
  });

  add({
    id: 'R1', category: 'regression', name: 'Legacy call without parameters keeps the plain array shape', expected: 'HTTP 200, data array, no pagination field',
    run: async () => {
      const response = await list();
      const rows = response.json?.data;
      const good = response.status === 200 && Array.isArray(rows) && rows.length === total && !('pagination' in (response.json ?? {}));
      return good ? ok(`rows=${rows?.length}, no pagination`) : fail('legacy shape changed', JSON.stringify({ status: response.status, count: rows?.length, hasPagination: 'pagination' in (response.json ?? {}) }));
    },
  });

  add({
    id: 'R2', category: 'regression', name: 'Admin dashboard still works', expected: 'HTTP 200',
    run: async () => {
      const response = await api('/api/admin/dashboard-stats', { token: adminToken });
      return response.status === 200 ? ok('200') : fail(`expected 200, got ${response.status}`);
    },
  });

  add({
    id: 'S1', category: 'security', name: 'Student cannot read the admin roster', expected: 'HTTP 403',
    run: async () => {
      const response = await api('/api/admin/students', { token: studentToken });
      return response.status === 403 ? ok('403') : fail(`expected 403, got ${response.status}`);
    },
  });

  add({
    id: 'S2', category: 'security', name: 'Anonymous roster access is denied', expected: 'HTTP 401',
    run: async () => {
      const response = await api('/api/admin/students');
      return response.status === 401 ? ok('401') : fail(`expected 401, got ${response.status}`);
    },
  });

  add({
    id: 'R3', category: 'regression', name: 'Health endpoint still works', expected: 'HTTP 200',
    run: async () => {
      const response = await api('/health');
      return response.status === 200 ? ok('200') : fail(`expected 200, got ${response.status}`);
    },
  });

  return checks;
}
