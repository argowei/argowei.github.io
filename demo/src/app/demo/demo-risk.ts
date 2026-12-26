import type { Device } from '../core/device.models';
import type {
  AssessmentHistory,
  DeviceRisk,
  RiskWeights,
  SavedAssessment,
} from '../core/risk.models';
import type { ScanWithPorts } from '../core/scan.models';
import { ARRIVAL_SCAN_ID, type DemoState } from './demo-data';

const DAY = 24 * 60 * 60 * 1000;
const HISTORY_LIMIT = 50;
const WEIGHTS: Readonly<RiskWeights> = {
  unknown_device: 20,
  unknown_vendor: 15,
  new_open_port: 20,
  trusted_discount: 20,
};
type FinishedScan = ScanWithPorts & { finished_at: string };

/**
 * Only the demo scenario: each device has one fixed documentation address
 * and a private MAC. Trust edits and new simulated results live in this tab.
 */
export function demoRisk(
  state: DemoState,
  device: Device,
  now = Date.now(),
): SavedAssessment['review'] {
  const scans = state.scans
    .filter((scan) => scan.device_id === device.id && scan.status === 'completed')
    .sort((a, b) => b.id - a.id)
    .slice(0, 2)
    .filter((scan): scan is FinishedScan => scan.finished_at !== null);
  const evidence = portEvidence(device, scans, now);
  const contributions: DeviceRisk['contributions'] = [];
  const gaps: DeviceRisk['gaps'] = ['local_address'];

  if (device.trust_level === 'unknown')
    contributions.push({ signal: 'unknown_device', points: WEIGHTS.unknown_device });
  const { ports } = evidence;
  if (ports.state === 'compared') {
    if (ports.uncompared) gaps.push('uncompared_ports');
    if (ports.opened)
      contributions.push({ signal: 'new_open_port', points: WEIGHTS.new_open_port });
  } else {
    gaps.push(ports.state === 'target_changed' ? 'target_changed' : 'no_scan_comparison');
  }
  if (device.trust_level === 'trusted')
    contributions.push({ signal: 'manually_trusted', points: -WEIGHTS.trusted_discount });

  return {
    device_id: device.id,
    evaluated_at: new Date(now).toISOString(),
    trust_level: device.trust_level,
    weights: { ...WEIGHTS },
    score: Math.max(
      0,
      contributions.reduce((sum, item) => sum + item.points, 0),
    ),
    contributions,
    gaps,
    scans: scans.map(({ id, started_at, finished_at }) => ({ id, started_at, finished_at })),
    ...evidence,
  };
}

/** Only events in this tab have a known assessment at the time of the change. */
export function saveAssessment(
  state: DemoState,
  device: Device,
  reason: SavedAssessment['reason'],
  now = Date.now(),
): void {
  const items = state.assessments.get(device.id) ?? [];
  const review = demoRisk(state, device, now);
  if (reason === 'device_discovered') {
    review.discovery = { scan_id: ARRIVAL_SCAN_ID, observed_at: device.first_seen };
  }
  items.unshift({
    id: state.nextAssessmentId++,
    reason,
    schema_version: 1,
    review,
  });
  items.splice(HISTORY_LIMIT);
  state.assessments.set(device.id, items);
}

export function assessmentHistory(
  state: DemoState,
  device: Device,
  includeDiscovery: boolean,
): AssessmentHistory {
  const items = state.assessments.get(device.id) ?? [];
  return {
    limit: HISTORY_LIMIT,
    items: includeDiscovery ? items : items.filter((item) => item.reason !== 'device_discovered'),
  };
}

type PortEvidence = Pick<DeviceRisk, 'ports' | 'ports_expire_at' | 'unavailable_reason'>;

function portEvidence(device: Device, [latest, prior]: FinishedScan[], now: number): PortEvidence {
  const missing = (reason: NonNullable<DeviceRisk['unavailable_reason']>): PortEvidence => ({
    ports: { state: 'unavailable' },
    unavailable_reason: reason,
    ports_expire_at: null,
  });
  if (!prior) return missing('insufficient_history');
  const end = Date.parse(latest.finished_at);
  const start = Date.parse(latest.started_at ?? '');
  const baseline = Date.parse(prior.started_at ?? '');
  const previous = Date.parse(prior.finished_at);
  const ordered = baseline <= previous && previous <= start && start <= end && previous < end;
  if (!ordered || end > now) return missing('invalid_time');
  if (end + DAY <= now) return missing('expired');
  if (latest.target_ip !== prior.target_ip) {
    return { ports: { state: 'target_changed' }, unavailable_reason: null, ports_expire_at: null };
  }
  const address = device.addresses[0];
  const seen = Date.parse(address.last_seen);
  if (
    address.ip_address !== latest.target_ip ||
    !(seen + DAY > now && seen <= now && Date.parse(address.first_seen) <= baseline)
  ) {
    return missing('unverified_address');
  }

  let opened = 0;
  let uncompared = 0;
  for (const { protocol, port, state } of latest.ports) {
    if (state !== 'open') continue;
    const before = prior.ports.find((row) => row.protocol === protocol && row.port === port);
    if (before?.state === 'closed') opened++;
    else if (before?.state !== 'open') uncompared++;
  }
  return {
    ports: { state: 'compared', opened, uncompared },
    ports_expire_at: new Date(Math.min(end, seen) + DAY).toISOString(),
    unavailable_reason: null,
  };
}
