/**
 * Self-contained synthetic data for the static demo. RFC 5737 documentation
 * addresses and locally administered MACs represent no real network identity.
 */
import type { Alert, AlertsStatus } from '../core/alerts.models';
import type { Device, DeviceName, Evidence } from '../core/device.models';
import type { DiscoveryInterfaceStatus } from '../core/discovery.models';
import type { TimelineEvent } from '../core/event.models';
import type { Group } from '../core/group.models';
import type { SavedAssessment } from '../core/risk.models';
import type { ScanSchedule } from '../core/schedule.models';
import type { ScanWithPorts } from '../core/scan.models';

export interface DemoState {
  devices: Device[];
  discovery: DiscoveryInterfaceStatus[];
  groups: Group[];
  alerts: Alert[];
  events: TimelineEvent[];
  scans: ScanWithPorts[];
  schedules: ScanSchedule[];
  assessments: Map<number, SavedAssessment[]>;
  nextAssessmentId: number;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const DEMO_USERNAME = 'demo';
export const UNASSIGNED_GROUP_ID = 1;

const SYSTEM_GROUPS: [slug: string, name: string, description: string, defaults: object][] = [
  [
    'unassigned',
    'Unassigned',
    'Devices that have not been classified yet. New devices start here.',
    {},
  ],
  [
    'trusted',
    'Trusted',
    'Full LAN and internet access, no restrictions.',
    { internet: 'allow', lan: 'allow' },
  ],
  [
    'servers',
    'Servers',
    'Full access; regular hardening checks.',
    { internet: 'allow', lan: 'allow', hardening_checks: true },
  ],
  [
    'guest',
    'Guest',
    'Internet only, no LAN access, DNS filter active.',
    { internet: 'allow', lan: 'block', dns_filter: true },
  ],
  [
    'iot',
    'IoT',
    'Internet allowed, no access to trusted devices, trackers blocked.',
    { internet: 'allow', lan: 'block_trusted', tracker_block: true },
  ],
  [
    'kids',
    'Kids',
    'Internet on a schedule, category blocking active.',
    { internet: 'schedule', lan: 'allow', category_blocking: true },
  ],
  [
    'quarantine',
    'Quarantine',
    'No internet, no LAN, essential services only; released manually.',
    { internet: 'block', lan: 'block', essential_services_only: true, manual_release: true },
  ],
  ['blocked', 'Blocked', 'Completely blocked.', { internet: 'block', lan: 'block' }],
];

interface DeviceSeed {
  name: string;
  label: string;
  notes: string;
  online: boolean;
  trust: Device['trust_level'];
  type: Device['device_type'];
  confidence: number;
  evidence: Omit<Evidence, 'type'>[];
  group: number;
  firstSeenAgo: number;
  lastSeenAgo: number;
}

const GROUP = { trusted: 2, servers: 3, iot: 5 } as const;

const SEEDS: DeviceSeed[] = [
  {
    name: 'lab-router',
    label: 'Lab router',
    notes: 'Gateway of the lab network.',
    online: true,
    trust: 'trusted',
    type: 'router',
    confidence: 90,
    evidence: [{ kind: 'hostname', detail: 'Name contains "router"', weight: 90 }],
    group: GROUP.trusted,
    firstSeenAgo: 12 * DAY,
    lastSeenAgo: 2 * MINUTE,
  },
  {
    name: 'lab-server',
    label: 'Build server',
    notes: '',
    online: true,
    trust: 'trusted',
    type: 'server',
    confidence: 85,
    evidence: [
      { kind: 'hostname', detail: 'Name contains "server"', weight: 60 },
      { kind: 'port', detail: 'Port 22 (SSH) answers', weight: 25 },
    ],
    group: GROUP.servers,
    firstSeenAgo: 10 * DAY,
    lastSeenAgo: 4 * MINUTE,
  },
  {
    name: 'lab-laptop',
    label: 'Test laptop',
    notes: '',
    online: true,
    trust: 'normal',
    type: 'laptop',
    confidence: 75,
    evidence: [{ kind: 'hostname', detail: 'Name contains "laptop"', weight: 75 }],
    group: UNASSIGNED_GROUP_ID,
    firstSeenAgo: 7 * DAY,
    lastSeenAgo: 8 * MINUTE,
  },
  {
    name: 'lab-printer',
    label: 'Office printer',
    notes: 'Offline since the last power cycle.',
    online: false,
    trust: 'unknown',
    type: 'printer',
    confidence: 70,
    evidence: [{ kind: 'hostname', detail: 'Name contains "printer"', weight: 70 }],
    group: UNASSIGNED_GROUP_ID,
    firstSeenAgo: 5 * DAY,
    lastSeenAgo: 3 * HOUR + 10 * MINUTE,
  },
  {
    name: 'lab-sensor',
    label: 'Temperature sensor',
    notes: '',
    online: true,
    trust: 'restricted',
    type: 'iot',
    confidence: 65,
    evidence: [
      { kind: 'hostname', detail: 'Name contains "sensor"', weight: 40 },
      { kind: 'mdns', detail: 'Advertises _mqtt._tcp', weight: 25 },
    ],
    group: GROUP.iot,
    firstSeenAgo: 2 * DAY,
    lastSeenAgo: 6 * MINUTE,
  },
];

const iso = (now: number, ago: number) => new Date(now - ago).toISOString();

// A direct visit to this profile starts the optional first-discovery example.
export const ARRIVAL_ID = SEEDS.length + 1;
export const ARRIVAL_PATH = `/devices/${ARRIVAL_ID}/`;
export const ARRIVAL_SCAN_ID = 120;
const GUEST: DeviceSeed = {
  name: 'lab-guest',
  label: 'New lab guest',
  notes: '',
  online: true,
  trust: 'unknown',
  type: 'unknown',
  confidence: 0,
  evidence: [],
  group: UNASSIGNED_GROUP_ID,
  firstSeenAgo: 0,
  lastSeenAgo: 0,
};

function seedDevice(seed: DeviceSeed, index: number, now: number, groups: Group[]): Device {
  const id = index + 1;
  const first = iso(now, seed.firstSeenAgo);
  const last = iso(now, seed.lastSeenAgo);
  const names: DeviceName[] = [{ source: 'dhcp', name: seed.name, last_seen: last }];
  const group = groups.find((g) => g.id === seed.group) as Group;

  return {
    id,
    name: seed.name,
    name_source: 'dhcp',
    label: seed.label,
    notes: seed.notes,
    display_name: seed.label,
    mac_address: `02:00:00:00:00:${String(id).padStart(2, '0')}`,
    vendor: null,
    locally_administered_mac: true,
    is_online: seed.online,
    trust_level: seed.trust,
    device_type: seed.type,
    type_source: 'inferred',
    type_override: null,
    inferred: {
      device_type: seed.type,
      confidence: seed.confidence,
      evidence: seed.evidence.map((item) => ({ ...item, type: seed.type })),
    },
    group_id: group.id,
    group: { id: group.id, name: group.name },
    first_seen: first,
    last_seen: last,
    addresses: [
      {
        id,
        device_id: id,
        ip_address: `192.0.2.${id}`,
        protocol: 'V4',
        source: 'Arp',
        first_seen: first,
        last_seen: last,
      },
    ],
    names,
  };
}

function newDeviceAlert(
  id: number,
  device: Device,
  state: Pick<
    Alert,
    'status' | 'acknowledged_at' | 'acknowledged_by' | 'resolved_at' | 'resolved_by'
  >,
): Alert {
  return {
    id,
    type: 'device.new',
    severity: 'warning',
    created_at: device.first_seen,
    ...state,
    device: {
      id: device.id,
      display_name: device.display_name,
      mac_address: device.mac_address,
      vendor: device.vendor,
    },
    payload: {
      mac: device.mac_address,
      vendor: device.vendor,
      interface: 'demo-lan',
      ip: device.addresses[0].ip_address,
      suggested_actions: [
        {
          action: 'trust',
          label: 'Trust',
          available: true,
          effect: 'Sets the trust level to trusted.',
        },
        {
          action: 'restrict',
          label: 'Restrict',
          available: true,
          effect: 'Sets the trust level to restricted.',
        },
        {
          action: 'block',
          label: 'Block',
          available: false,
          reason: 'Needs gateway or router integration, which is not set up yet.',
        },
        {
          action: 'quarantine',
          label: 'Quarantine',
          available: false,
          reason: 'Needs gateway or router integration, which is not set up yet.',
        },
      ],
    },
  };
}

/** A fresh demo inventory, with all times relative to `now`. */
export function createDemoState(now = Date.now(), withArrival = false): DemoState {
  const groups: Group[] = SYSTEM_GROUPS.map(([slug, name, description, defaults], index) => ({
    id: index + 1,
    slug,
    name,
    description,
    is_system: true,
    defaults: defaults as Record<string, unknown>,
    device_count: 0,
    created_at: iso(now, 30 * DAY),
  }));

  const seeds = withArrival ? [...SEEDS, GUEST] : SEEDS;
  const devices = seeds.map((seed, index) => seedDevice(seed, index, now, groups));
  const [, server, laptop, printer, sensor] = devices;
  const lastSuccess = iso(now, withArrival ? 0 : MINUTE);
  const lastFailure = iso(now, 2 * MINUTE);
  const discovery: DiscoveryInterfaceStatus[] = [
    {
      interface: 'demo-lan',
      last_attempt_at: lastSuccess,
      last_success_at: lastSuccess,
      last_summary: {
        hosts_seen: devices.filter((device) => device.is_online).length,
        new_devices: withArrival ? 1 : 0,
        new_addresses: withArrival ? 1 : 0,
        reassigned_addresses: 0,
        new_alerts: withArrival ? 1 : 0,
        came_online: 0,
        went_offline: 0,
      },
      last_error: null,
      last_failure_at: null,
      consecutive_failures: 0,
    },
    {
      interface: 'demo-wifi',
      last_attempt_at: lastFailure,
      last_success_at: null,
      last_summary: null,
      last_error: 'Simulated scan failure.',
      last_failure_at: lastFailure,
      consecutive_failures: 2,
    },
  ];

  const alerts: Alert[] = [
    newDeviceAlert(4, sensor, {
      status: 'acknowledged',
      acknowledged_at: iso(now, 2 * DAY - 20 * MINUTE),
      acknowledged_by: DEMO_USERNAME,
      resolved_at: null,
      resolved_by: null,
    }),
    newDeviceAlert(3, printer, {
      status: 'open',
      acknowledged_at: null,
      acknowledged_by: null,
      resolved_at: null,
      resolved_by: null,
    }),
    newDeviceAlert(2, laptop, {
      status: 'resolved',
      acknowledged_at: iso(now, 7 * DAY - 5 * MINUTE),
      acknowledged_by: DEMO_USERNAME,
      resolved_at: iso(now, 7 * DAY - 10 * MINUTE),
      resolved_by: DEMO_USERNAME,
    }),
    newDeviceAlert(1, server, {
      status: 'acknowledged',
      acknowledged_at: iso(now, 10 * DAY - 5 * MINUTE),
      acknowledged_by: DEMO_USERNAME,
      resolved_at: null,
      resolved_by: null,
    }),
  ];

  const event = (
    id: number,
    device: Device,
    type: string,
    severity: TimelineEvent['severity'],
    ago: number,
    payload: Record<string, unknown>,
  ): TimelineEvent => ({
    id,
    cursor: String(id),
    occurred_at: iso(now, ago),
    type,
    schema_version: 1,
    severity,
    device: {
      id: device.id,
      display_name: device.display_name,
      mac_address: device.mac_address,
      vendor: device.vendor,
    },
    payload,
  });
  // The laptop and sensor leave and rejoin at different times. Their
  // latest transitions agree with the recorded inventory at launch.
  const offline = (id: number, device: Device, hoursAgo: number) =>
    event(id, device, 'device.offline', 'info', hoursAgo * HOUR, {
      interface: 'demo-lan',
      last_seen: iso(now, hoursAgo * HOUR + 10 * MINUTE),
      policy: { offline_after_missed_scans: 3, offline_after_secs: 90 },
      missed_scans: 3,
      silent_for_secs: 600,
    });
  // Pair each return with the same last sighting that triggered its departure.
  const rejoin = (id: number, device: Device, hoursAgo: number, offlineEvent: TimelineEvent) =>
    event(id, device, 'device.online', 'info', hoursAgo * HOUR, {
      ip: device.addresses[0].ip_address,
      interface: 'demo-lan',
      scan_id: 100 + id,
      last_seen_before: offlineEvent.payload['last_seen'],
    });
  const laptopAway = offline(3, laptop, 23);
  const sensorRestart = offline(4, sensor, 19.3);
  const laptopAsleep = offline(7, laptop, 15);
  const printerIdle = offline(8, printer, 13.25);
  const sensorIdle = offline(9, sensor, 11);
  const laptopIdle = offline(13, laptop, 5.3);
  const sensorAway = offline(14, sensor, 5);
  const events = [
    event(19, server, 'port.opened', 'warning', 20 * MINUTE, {
      scan_id: 2,
      previous_scan_id: 1,
      target: '192.0.2.2',
      protocol: 'tcp',
      port: 80,
      service: { service: 'http', product: 'nginx', version: '1.27' },
    }),
    event(18, server, 'scan.completed', 'info', 20 * MINUTE, {
      scan_id: 2,
      profile: 'service',
      target: '192.0.2.2',
      open_ports: [22, 80],
      duration_secs: 1.4,
    }),
    rejoin(17, laptop, 0.9, laptopIdle),
    offline(16, printer, 3),
    rejoin(15, sensor, 4.5, sensorAway),
    sensorAway,
    laptopIdle,
    rejoin(12, laptop, 7.5, laptopAsleep),
    rejoin(11, printer, 10.25, printerIdle),
    rejoin(10, sensor, 10.5, sensorIdle),
    sensorIdle,
    printerIdle,
    laptopAsleep,
    rejoin(6, laptop, 17.5, laptopAway),
    rejoin(5, sensor, 18.5, sensorRestart),
    sensorRestart,
    laptopAway,
    event(2, server, 'scan.completed', 'info', DAY, {
      scan_id: 1,
      profile: 'service',
      target: '192.0.2.2',
      open_ports: [22],
      duration_secs: 1.2,
    }),
    event(1, sensor, 'device.discovered', 'info', 2 * DAY, {
      scan_id: 101,
      ip: '192.0.2.5',
      interface: 'demo-lan',
      baseline: false,
    }),
  ];
  if (withArrival) {
    const guest = devices[ARRIVAL_ID - 1];
    alerts.unshift(
      newDeviceAlert(5, guest, {
        status: 'open',
        acknowledged_at: null,
        acknowledged_by: null,
        resolved_at: null,
        resolved_by: null,
      }),
    );
    events.unshift(
      event(20, guest, 'device.discovered', 'info', 0, {
        scan_id: ARRIVAL_SCAN_ID,
        ip: guest.addresses[0].ip_address,
        interface: discovery[0].interface,
        baseline: false,
      }),
    );
  }
  const ssh = {
    protocol: 'tcp',
    port: 22,
    state: 'open',
    reason: 'syn-ack',
    service: 'ssh',
    product: 'OpenSSH',
    version: '9.6',
    extra_info: null,
  };
  const scans: ScanWithPorts[] = [
    {
      id: 2,
      device_id: server.id,
      target_ip: '192.0.2.2',
      profile: 'service',
      status: 'completed',
      requested_by: 'demo',
      schedule_id: null,
      created_at: iso(now, 20 * MINUTE),
      started_at: iso(now, 20 * MINUTE),
      finished_at: iso(now, 20 * MINUTE - 2_000),
      error: null,
      nmap_version: 'demo',
      open_ports: 2,
      ports: [
        ssh,
        {
          protocol: 'tcp',
          port: 80,
          state: 'open',
          reason: 'syn-ack',
          service: 'http',
          product: 'nginx',
          version: '1.27',
          extra_info: null,
        },
      ],
    },
    {
      id: 1,
      device_id: server.id,
      target_ip: '192.0.2.2',
      profile: 'service',
      status: 'completed',
      requested_by: 'demo',
      schedule_id: null,
      created_at: iso(now, DAY),
      started_at: iso(now, DAY),
      finished_at: iso(now, DAY - 2_000),
      error: null,
      nmap_version: 'demo',
      open_ports: 1,
      // The review score requires an explicit earlier state for HTTP.
      ports: [
        ssh,
        {
          protocol: 'tcp',
          port: 80,
          state: 'closed',
          reason: 'reset',
          service: 'http',
          product: null,
          version: null,
          extra_info: null,
        },
      ],
    },
  ];
  const nextAtThree = new Date(now);
  nextAtThree.setUTCHours(3, 0, 0, 0);
  if (nextAtThree.getTime() <= now) nextAtThree.setUTCDate(nextAtThree.getUTCDate() + 1);
  const schedules: ScanSchedule[] = [
    {
      id: 1,
      name: 'Nightly build server',
      cron: '0 3 * * *',
      description: 'At 03:00 UTC',
      profile: 'service',
      target: { kind: 'device', id: server.id },
      target_name: server.display_name,
      enabled: true,
      created_by: DEMO_USERNAME,
      created_at: iso(now, DAY),
      last_run_at: iso(now, DAY),
      next_run_at: nextAtThree.toISOString(),
      upcoming: [0, 1, 2].map((days) => new Date(nextAtThree.getTime() + days * DAY).toISOString()),
    },
  ];

  const state: DemoState = {
    devices,
    discovery,
    groups,
    alerts,
    events,
    scans,
    schedules,
    assessments: new Map(),
    nextAssessmentId: 1,
  };
  refreshGroupCounts(state);
  return state;
}

/** Keeps each group's `device_count` in step with the devices in it. */
export function refreshGroupCounts(state: DemoState): void {
  for (const group of state.groups) {
    group.device_count = state.devices.filter((device) => device.group_id === group.id).length;
  }
}

export function alertsStatus(state: DemoState): AlertsStatus {
  const count = (status: Alert['status']) => state.alerts.filter((a) => a.status === status).length;
  return {
    open: count('open'),
    acknowledged: count('acknowledged'),
    baseline: { state: 'done', window_secs: 0, ends_at: null },
  };
}
