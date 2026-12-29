import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { Alert, AlertPage, AlertsStatus } from '../core/alerts.models';
import { Device } from '../core/device.models';
import { DiscoveryInterfaceStatus } from '../core/discovery.models';
import { EventPage } from '../core/event.models';
import { Group } from '../core/group.models';
import { ObservationSnapshot } from '../core/observations.service';
import { AssessmentHistory, DeviceRisk } from '../core/risk.models';
import { Scan, ScanComparison, ScanWithPorts } from '../core/scan.models';
import { CronPreview, ScanSchedule } from '../core/schedule.models';
import { createDemoReview } from '../environment';
import { createDemoBackend } from './demo-backend';
import { createDemoState } from './demo-data';
import { demoRisk } from './demo-risk';

const NOW = Date.parse('2026-06-01T12:00:00Z');

function client(entryPath = '/'): HttpClient {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(withInterceptors([createDemoBackend(NOW, entryPath)]))],
  });
  return TestBed.inject(HttpClient);
}

const get = <T>(http: HttpClient, url: string) => firstValueFrom(http.get<T>(url));

async function statusOf(promise: Promise<unknown>): Promise<number> {
  try {
    await promise;
  } catch (error) {
    return (error as HttpErrorResponse).status;
  }
  throw new Error('expected the request to fail');
}

describe('demo data', () => {
  it('starts each demo review just before the three most recent device changes', async () => {
    const http = client();
    const review = createDemoReview(NOW);
    const initial = review.read()!;
    const page = await get<EventPage>(http, '/api/events?after=' + initial.cursor);
    expect(page.items.map((item) => item.device?.id)).toEqual([2, 2, 3, 4]);
    expect(page.items.every((item) => item.occurred_at > initial.at)).toBe(true);
    review.write({ cursor: page.items[0].cursor, at: new Date(NOW).toISOString() });
    expect(review.read()).not.toEqual(initial);
    expect(createDemoReview(NOW).read()).toEqual(initial);
  });

  it('uses only documentation addresses and locally administered MACs', () => {
    const { devices } = createDemoState(NOW);

    expect(devices).toHaveLength(5);
    for (const device of devices) {
      expect(device.locally_administered_mac).toBe(true);
      expect(device.vendor).toBeNull();
      // Bit 1 of the first octet marks a locally administered address.
      expect(parseInt(device.mac_address.slice(0, 2), 16) & 0b10).toBe(0b10);
      for (const address of device.addresses) {
        expect(address.ip_address).toMatch(/^192\.0\.2\.\d+$/);
      }
    }
  });

  it('keeps the most recent presence transition in sync with inventory', () => {
    const { events, devices } = createDemoState(NOW);
    for (const device of devices) {
      const latest = events.find(
        (e) => e.device?.id === device.id && ['device.online', 'device.offline'].includes(e.type),
      );
      if (latest) expect(latest.type).toBe(device.is_online ? 'device.online' : 'device.offline');
    }
    expect(events.map((e) => e.occurred_at)).toEqual(
      events
        .map((e) => e.occurred_at)
        .sort()
        .reverse(),
    );
  });

  it('keeps the printer evidence consistent with its last sighting and the walkthrough', () => {
    const { events, devices } = createDemoState(NOW);
    const printer = devices.find((device) => device.id === 4)!;
    const latest = events.find((entry) => entry.device?.id === printer.id)!;
    expect(latest).toMatchObject({
      type: 'device.offline',
      schema_version: 1,
      payload: {
        last_seen: printer.last_seen,
        missed_scans: 3,
        silent_for_secs: 600,
        policy: { offline_after_missed_scans: 3, offline_after_secs: 90 },
      },
    });
    expect(Date.parse(latest.occurred_at) - Date.parse(printer.last_seen)).toBe(600_000);
  });

  it('records each return against the preceding departure of that device', () => {
    const { events } = createDemoState(NOW);
    for (const entry of events.filter((item) => item.type === 'device.online')) {
      const previous = events.find(
        (item) =>
          item.device?.id === entry.device?.id &&
          item.id < entry.id &&
          item.type === 'device.offline',
      );
      expect(previous).toBeDefined();
      expect(entry.payload['scan_id']).toBeTypeOf('number');
      expect(entry.payload['last_seen_before']).toBe(previous?.payload['last_seen']);
    }
  });

  it('puts every device in an existing group and counts them', () => {
    const { devices, groups } = createDemoState(NOW);

    for (const device of devices) {
      expect(groups.map((g) => g.id)).toContain(device.group_id);
    }
    expect(groups.reduce((sum, g) => sum + g.device_count, 0)).toBe(devices.length);
  });
});

describe('demo backend', () => {
  it('answers the session probe as a signed-in demo user', async () => {
    const http = client();

    expect(await get(http, '/api/auth/status')).toEqual({ setup_required: false });
    expect(await get(http, '/api/auth/me')).toEqual({ username: 'demo' });
    expect(await get(http, '/api/health')).toEqual({ status: 'ok', database: 'ok' });
  });

  it('requires a new login after signing out, and accepts any credentials', async () => {
    const http = client();

    await firstValueFrom(http.post('/api/auth/logout', null));
    expect(await statusOf(get(http, '/api/auth/me'))).toBe(401);
    expect(await statusOf(get(http, '/api/devices'))).toBe(401);
    expect(await statusOf(get(http, '/api/discovery/status'))).toBe(401);
    expect(await statusOf(get(http, '/api/observations'))).toBe(401);
    expect(await statusOf(get(http, '/api/events'))).toBe(401);
    expect(await statusOf(get(http, '/api/devices/2/scans'))).toBe(401);
    expect(await statusOf(get(http, '/api/devices/2/risk'))).toBe(401);
    expect(await statusOf(get(http, '/api/devices/2/risk/history'))).toBe(401);
    expect(await statusOf(get(http, '/api/scan-schedules'))).toBe(401);

    await firstValueFrom(http.post('/api/auth/login', { username: 'x', password: 'y' }));
    expect(await get<Device[]>(http, '/api/devices')).toHaveLength(5);
  });

  it('lists and fetches devices', async () => {
    const http = client();

    const devices = await get<Device[]>(http, '/api/devices');
    expect(devices.map((d) => d.display_name)).toContain('Build server');

    const one = await get<Device>(http, `/api/devices/${devices[0].id}`);
    expect(one.id).toBe(devices[0].id);
    expect(await statusOf(get(http, '/api/devices/999'))).toBe(404);
  });

  it('shows both successful and failed discovery using only fixture data', async () => {
    const http = client();
    const [success, failure] = await get<DiscoveryInterfaceStatus[]>(http, '/api/discovery/status');
    expect(success).toMatchObject({
      interface: 'demo-lan',
      last_success_at: '2026-06-01T11:59:00.000Z',
      last_summary: { hosts_seen: 4 },
      consecutive_failures: 0,
    });
    expect(failure).toMatchObject({
      interface: 'demo-wifi',
      last_success_at: null,
      last_error: 'Simulated scan failure.',
      consecutive_failures: 2,
    });
  });

  it('keeps the seeded gateway and session visible without IPv6 routes', async () => {
    const http = client();
    const [gateway, server] = await get<Device[]>(http, '/api/devices');
    const { interfaces, checkedAt, sources } = await get<ObservationSnapshot>(
      http,
      '/api/observations',
    );
    expect(Date.parse(checkedAt!)).not.toBeNaN();
    expect(sources).toEqual({
      neighborCache: true,
      ipv4DefaultRoutes: true,
      ipv6DefaultRoutes: false,
      tcpSessions: true,
    });
    expect(interfaces.map((entry) => entry.name)).toEqual(['demo-lan', 'demo-wifi']);
    expect(interfaces[0].devices[gateway.id]).toMatchObject({
      gateway: true,
      states: ['REACHABLE'],
    });
    expect(interfaces[0].devices[server.id]).toMatchObject({ gateway: false, tcpSessions: 1 });
    expect(interfaces[1].devices).toEqual({});
  });

  it('applies a patch and derives the dependent fields', async () => {
    const http = client();
    const [first] = await get<Device[]>(http, '/api/devices');

    const patched = await firstValueFrom(
      http.patch<Device>(`/api/devices/${first.id}`, {
        label: '  Renamed  ',
        trust_level: 'suspicious',
        type_override: 'printer',
        group_id: 4,
      }),
    );

    expect(patched.display_name).toBe('Renamed');
    expect(patched.trust_level).toBe('suspicious');
    expect(patched.device_type).toBe('printer');
    expect(patched.type_source).toBe('manual');
    expect(patched.group).toEqual({ id: 4, name: 'Guest' });

    const cleared = await firstValueFrom(
      http.patch<Device>(`/api/devices/${first.id}`, { label: null, type_override: null }),
    );
    expect(cleared.display_name).toBe(first.name);
    expect(cleared.device_type).toBe(first.inferred.device_type);
    expect(cleared.type_source).toBe('inferred');
  });

  it('shows a renamed device by its current name in alerts', async () => {
    const http = client();
    await firstValueFrom(http.patch('/api/devices/4', { label: 'Renamed printer' }));

    const alerts = await get<AlertPage>(http, '/api/alerts?status=active');
    expect(alerts.items.find((alert) => alert.device?.id === 4)?.device?.display_name).toBe(
      'Renamed printer',
    );
  });

  it('rejects invalid patches and leaves the device unchanged', async () => {
    const http = client();
    const [first] = await get<Device[]>(http, '/api/devices');

    for (const body of [
      { trust_level: 'godmode' },
      { type_override: 'toaster' },
      { group_id: 99 },
    ]) {
      expect(await statusOf(firstValueFrom(http.patch(`/api/devices/${first.id}`, body)))).toBe(
        400,
      );
    }
    expect(await get<Device>(http, `/api/devices/${first.id}`)).toEqual(first);
  });

  it('keeps group counts in step with moved devices', async () => {
    const http = client();
    const [first] = await get<Device[]>(http, '/api/devices');
    const before = await get<Group[]>(http, '/api/groups');

    await firstValueFrom(http.patch(`/api/devices/${first.id}`, { group_id: 8 }));

    const after = await get<Group[]>(http, '/api/groups');
    const count = (groups: Group[], id: number) => groups.find((g) => g.id === id)?.device_count;
    expect(count(after, 8)).toBe(count(before, 8)! + 1);
    expect(count(after, first.group_id)).toBe(count(before, first.group_id)! - 1);
  });

  it('does not hand out its internal state', async () => {
    const http = client();

    const devices = await get<Device[]>(http, '/api/devices');
    devices[0].notes = 'tampered';

    expect((await get<Device[]>(http, '/api/devices'))[0].notes).not.toBe('tampered');
  });

  it('pages from the two newest active alerts to the older server without mixing views', async () => {
    const http = client();
    const active = await get<AlertPage>(http, '/api/alerts?status=active');
    expect(active.items.map((row) => row.device?.id)).toEqual([5, 4]);
    expect(active.next_before).toBe(active.items[1].id);
    const older = await get<AlertPage>(
      http,
      `/api/alerts?status=active&before=${active.next_before}`,
    );
    expect(older.items.map((row) => row.device?.id)).toEqual([2]);
    expect(older.next_before).toBeNull();
    const times = [...active.items, ...older.items].map((row) => row.created_at);
    expect(times).toEqual([...times].sort().reverse());
    const resolved = await get<AlertPage>(http, '/api/alerts?status=resolved');
    expect(resolved.items.map((row) => row.device?.id)).toEqual([3]);
    expect(resolved.next_before).toBeNull();
  });

  it('keeps webhook delivery disabled and rejects test requests locally', async () => {
    const http = client();
    const path = '/api/alerts/webhook';
    const before = await get(http, path);
    expect(before).toMatchObject({ mode: 'disabled', test: 'idle', delivered: 0 });
    expect(await statusOf(firstValueFrom(http.post(path + '/test', null)))).toBe(409);
    expect(await get(http, path)).toEqual(before);
  });

  it('moves alerts through acknowledge and resolve', async () => {
    const http = client();

    const active = await get<AlertPage>(http, '/api/alerts?status=active');
    expect(active.items.map((a) => a.status).sort()).toEqual(['acknowledged', 'open']);
    const open = active.items.find((a) => a.status === 'open') as Alert;

    const acknowledged = await firstValueFrom(
      http.post<Alert>(`/api/alerts/${open.id}/acknowledge`, null),
    );
    expect(acknowledged.status).toBe('acknowledged');
    expect(acknowledged.acknowledged_by).toBe('demo');

    const resolved = await firstValueFrom(http.post<Alert>(`/api/alerts/${open.id}/resolve`, null));
    expect(resolved.status).toBe('resolved');

    const status = await get<AlertsStatus>(http, '/api/alerts/status');
    expect(status).toMatchObject({ open: 0, acknowledged: 2 });
    const done = await get<AlertPage>(http, '/api/alerts?status=resolved');
    expect(done.items.map((a) => a.id)).toContain(open.id);
    expect(await statusOf(firstValueFrom(http.post('/api/alerts/999/resolve', null)))).toBe(404);
  });

  it('uses Angular request parameters when applying the overview window and page limit', async () => {
    const http = client();
    const params = {
      from: new Date(NOW - 24 * 3600000).toISOString(),
      to: new Date(NOW).toISOString(),
      limit: 200,
    };
    const day = await firstValueFrom(http.get<EventPage>('/api/events', { params }));
    expect(day.items).toHaveLength(18);
    expect(day.items.filter((item) => item.severity !== 'info').map((item) => item.type)).toEqual([
      'port.opened',
    ]);
    expect(day.items.every((item) => item.occurred_at >= params.from)).toBe(true);
    const limited = await firstValueFrom(
      http.get<EventPage>('/api/events', { params: { ...params, limit: 2 } }),
    );
    expect(limited.items).toEqual(day.items.slice(0, 2));
    expect(limited.next_before).toBe(limited.items[1].cursor);
  });

  it('serves the new timeline with filters and cursor paging', async () => {
    const http = client();
    const page = await get<EventPage>(http, '/api/events');
    const ids = page.items.map((event) => event.id);
    expect(ids).toEqual(Array.from({ length: 19 }, (_, i) => 19 - i));
    const first = await get<EventPage>(http, '/api/events?limit=3');
    expect(first.items).toEqual(page.items.slice(0, 3));
    expect(first.next_before).toBe(first.items[2].cursor);
    expect(
      (await get<EventPage>(http, '/api/events?device=2&type=scan.completed')).items,
    ).toHaveLength(2);
    expect(
      (await get<EventPage>(http, `/api/events?before=${page.items[2].cursor}`)).items.map(
        (event) => event.id,
      ),
    ).toEqual(ids.slice(3));
    expect(
      (await get<EventPage>(http, '/api/events?after=17')).items.map((event) => event.id),
    ).toEqual([19, 18]);
    expect(await statusOf(get(http, '/api/events?before=nope'))).toBe(400);
    expect(await get(http, '/api/events/types')).toContainEqual({
      type: 'port.opened',
      schema_version: 1,
      severity: 'warning',
    });
  });

  it('shows synthetic scan history, comparison and an immediate demo scan', async () => {
    const http = client();
    const history = await get<Scan[]>(http, '/api/devices/2/scans');
    expect(history.map((scan) => scan.id)).toEqual([2, 1]);
    expect((await get<ScanWithPorts>(http, '/api/scans/2')).ports.map((port) => port.port)).toEqual(
      [22, 80],
    );
    const comparison = await get<ScanComparison>(http, '/api/scans/2/diff?against=1');
    expect(comparison.diff.opened.map((port) => port.port)).toEqual([80]);

    const started = await firstValueFrom(
      http.post<Scan>('/api/devices/2/scans', { profile: 'service' }),
    );
    expect(started.status).toBe('completed');
    expect((await get<Scan[]>(http, '/api/devices/2/scans'))[0].id).toBe(started.id);
    expect((await get<EventPage>(http, '/api/events?after=19')).items[0].payload['scan_id']).toBe(
      started.id,
    );
    expect(await statusOf(get(http, '/api/scans/999'))).toBe(404);
  });

  it('explains the server score and clears the opening after a new unchanged result', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    try {
      const http = client();
      const read = () => get<DeviceRisk>(http, '/api/devices/2/risk');
      const history = () => get<AssessmentHistory>(http, '/api/devices/2/risk/history');
      const initial = await read();
      expect(await history()).toEqual({ limit: 50, items: [] });
      expect(initial).toMatchObject({
        score: 0,
        trust_level: 'trusted',
        weights: {
          unknown_device: 20,
          unknown_vendor: 15,
          new_open_port: 20,
          trusted_discount: 20,
        },
        contributions: [
          { signal: 'new_open_port', points: 20 },
          { signal: 'manually_trusted', points: -20 },
        ],
        gaps: ['local_address'],
        ports: { state: 'compared', opened: 1, uncompared: 0 },
        ports_expire_at: '2026-06-02T11:40:02.000Z',
      });
      expect(initial.scans.map((scan) => scan.id)).toEqual([2, 1]);
      expect(Object.keys(initial.scans[0]).sort()).toEqual(['finished_at', 'id', 'started_at']);
      expect((await get<ScanWithPorts>(http, '/api/scans/1')).ports).toContainEqual(
        expect.objectContaining({ port: 80, protocol: 'tcp', state: 'closed' }),
      );
      await firstValueFrom(http.patch('/api/devices/2', { trust_level: 'unknown' }));
      const changed = await read();
      expect(changed.score).toBe(40);
      vi.setSystemTime(NOW + 1000);
      await firstValueFrom(http.post('/api/devices/2/scans', { profile: 'service' }));
      const scanned = await read();
      expect(scanned).toMatchObject({
        score: 20,
        weights: initial.weights,
        contributions: [{ signal: 'unknown_device', points: 20 }],
        ports: { state: 'compared', opened: 0 },
        ports_expire_at: '2026-06-02T11:56:00.000Z',
      });
      const saved = await history();
      expect(saved.items).toEqual([
        { id: 2, reason: 'scan_completed', schema_version: 1, review: scanned },
        { id: 1, reason: 'trust_changed', schema_version: 1, review: changed },
      ]);
      expect(JSON.stringify(saved)).not.toMatch(/192\.0\.2\.|nginx|OpenSSH/);
      vi.setSystemTime(NOW + 24 * 60 * 60 * 1000);
      expect((await read()).unavailable_reason).toBe('unverified_address');
      expect(await history()).toEqual(saved);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not add the guest to a regular visit', async () => {
    const http = client('/devices/2/');
    expect(await statusOf(get(http, '/api/devices/6'))).toBe(404);
  });

  it.each(['/devices/6/', '/devices/6'])(
    'links one first assessment to the guest on entry at %s',
    async (entry) => {
      const http = client(entry);
      const read = () => get<AssessmentHistory>(http, '/api/devices/6/risk/history');
      const guest = await get<Device>(http, '/api/devices/6');
      const time = new Date(NOW).toISOString();
      expect(guest).toMatchObject({ first_seen: time, trust_level: 'unknown' });
      const { items } = await read();
      expect(items).toMatchObject([
        {
          reason: 'device_discovered',
          schema_version: 1,
          review: {
            device_id: 6,
            evaluated_at: time,
            score: 20,
            discovery: { scan_id: 120, observed_at: time },
            weights: { unknown_device: 20 },
            contributions: [{ signal: 'unknown_device', points: 20 }],
            gaps: ['local_address', 'no_scan_comparison'],
            scans: [],
          },
        },
      ]);
      expect(JSON.stringify(items)).not.toMatch(/192\.0\.2\.|02:00:00/);
      const events = await get<EventPage>(http, '/api/events?device=6');
      expect(events.items).toMatchObject([
        {
          type: 'device.discovered',
          occurred_at: time,
          payload: { scan_id: 120 },
        },
      ]);
      const alerts = await get<AlertPage>(http, '/api/alerts?status=active');
      expect(alerts.items[0]).toMatchObject({
        status: 'open',
        created_at: time,
        device: { id: 6 },
      });
      const [lan] = await get<DiscoveryInterfaceStatus[]>(http, '/api/discovery/status');
      expect(lan.last_success_at).toBe(time);
      expect(lan.last_summary).toMatchObject({ new_devices: 1, new_addresses: 1, new_alerts: 1 });
      expect(await get(http, '/api/devices/2/risk/history')).toEqual({
        limit: 50,
        items: [],
      });
      await firstValueFrom(http.patch('/api/devices/6', { trust_level: 'trusted' }));
      const changed = await read();
      expect(changed.items).toHaveLength(2);
      expect(changed.items[0]).toMatchObject({ reason: 'trust_changed', review: { score: 0 } });
      expect(changed.items[1]).toEqual(items[0]);
    },
  );

  it('only records successful trust changes or completed scans for existing devices and caps each independently', async () => {
    const http = client();
    const history = (id: number) =>
      get<AssessmentHistory>(http, '/api/devices/' + id + '/risk/history');
    expect(await statusOf(history(999))).toBe(404);
    await firstValueFrom(
      http.patch('/api/devices/2', { trust_level: 'trusted', notes: 'ignored' }),
    );
    expect(
      await statusOf(
        firstValueFrom(http.patch('/api/devices/2', { trust_level: 'normal', group_id: -1 })),
      ),
    ).toBe(400);
    expect(
      await statusOf(firstValueFrom(http.post('/api/devices/2/scans', { profile: 'invalid' }))),
    ).toBe(400);
    expect((await history(2)).items).toHaveLength(0);

    await firstValueFrom(http.patch('/api/devices/4', { trust_level: 'normal' }));
    for (let i = 0; i < 51; i++) {
      await firstValueFrom(
        http.patch('/api/devices/2', { trust_level: i % 2 ? 'normal' : 'unknown' }),
      );
    }
    const { items } = await history(2);
    expect(items).toHaveLength(50);
    expect(items[0].id).toBe(52);
    expect(items.at(-1)?.id).toBe(3);
    expect(items.every((item) => item.review.device_id === 2)).toBe(true);
    items[0].review.score = 99;
    expect((await history(2)).items[0].review.score).not.toBe(99);
    expect((await history(4)).items).toMatchObject([{ id: 1, review: { device_id: 4 } }]);
  });

  it('keeps missing and expired samples separate from a confirmed change', async () => {
    const http = client();
    expect(await statusOf(get(http, '/api/devices/999/risk'))).toBe(404);
    expect(await get<DeviceRisk>(http, '/api/devices/4/risk')).toMatchObject({
      score: 20,
      gaps: ['local_address', 'no_scan_comparison'],
      unavailable_reason: 'insufficient_history',
    });

    const state = createDemoState(NOW);
    const server = state.devices[1];
    server.trust_level = 'normal';
    const expires = Date.parse(demoRisk(state, server, NOW).ports_expire_at!);
    expect(demoRisk(state, server, expires)).toMatchObject({
      score: 0,
      unavailable_reason: 'expired',
      ports_expire_at: null,
    });
    state.scans[1].ports = state.scans[1].ports.filter((row) => row.port !== 80);
    expect(demoRisk(state, server, NOW)).toMatchObject({
      score: 0,
      gaps: ['local_address', 'uncompared_ports'],
      ports: { state: 'compared', opened: 0, uncompared: 1 },
    });
  });

  it('previews and edits demo schedules without pretending to run them', async () => {
    const http = client();
    const preview = await get<CronPreview>(
      http,
      '/api/scan-schedules/preview?cron=0%203%20*%20*%20*',
    );
    expect(preview.upcoming).toHaveLength(3);
    expect(await statusOf(get(http, '/api/scan-schedules/preview?cron=*%20*%20*%20*%20*'))).toBe(
      422,
    );
    const schedule = await firstValueFrom(
      http.post<ScanSchedule>('/api/scan-schedules', {
        name: 'Router',
        cron: '30 4 * * *',
        profile: 'quick',
        target: { kind: 'device', id: 1 },
      }),
    );
    expect(schedule.target_name).toBe('Lab router');
    const renamed = await firstValueFrom(
      http.patch<ScanSchedule>(`/api/scan-schedules/${schedule.id}`, { name: 'Router check' }),
    );
    expect(renamed.next_run_at).toBe(schedule.next_run_at);
    const off = await firstValueFrom(
      http.patch<ScanSchedule>(`/api/scan-schedules/${schedule.id}`, { enabled: false }),
    );
    expect(off.next_run_at).toBeNull();
    expect(
      (await get<ScanSchedule[]>(http, '/api/scan-schedules')).find(
        (item) => item.id === schedule.id,
      )?.enabled,
    ).toBe(false);
    await firstValueFrom(http.delete(`/api/scan-schedules/${schedule.id}`));
    expect(
      (await get<ScanSchedule[]>(http, '/api/scan-schedules')).some(
        (item) => item.id === schedule.id,
      ),
    ).toBe(false);
  });

  it('answers unknown API paths with 404', async () => {
    expect(await statusOf(get(client(), '/api/nope'))).toBe(404);
  });
});
