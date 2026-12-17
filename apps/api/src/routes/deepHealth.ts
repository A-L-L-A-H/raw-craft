import { defaultComputeBridge } from '@craft/compute-bridge';
import type { CraftDatabase } from '../db.ts';
import { probeGoControlPlane } from './controlPlaneProxy.ts';
import { probeCoreServer } from './coreServerProxy.ts';

/**
 * The state of every plane of the workspace.
 *
 * `/api/health` said "ok" as long as the database of the data plane was
 * there — even when the Rust core server was down, and even when the Go
 * control plane was down.
 *
 * So an operator who asked the server how it was got an answer that said
 * the workspace was fine while a third of it was not answering at all.
 * And a monitor that watched that answer saw a healthy workspace for as
 * long as the process was alive.
 *
 * So the state of every plane is asked, and each one is reported on its
 * own — and the whole is the worst of them, not the best.
 */
export type PlaneState = 'ok' | 'degraded' | 'down' | 'not-configured';

export interface PlaneHealth {
  /** The plane this is about. */
  plane: string;
  /** What the plane is doing. */
  state: PlaneState;
  /** Whether the plane is meant to be there at all. */
  configured: boolean;
  /** Where the plane is, when it is somewhere. */
  url: string | null;
  /** How long it took to answer, in milliseconds. */
  latencyMs: number | null;
  /** What is wrong, when something is. */
  detail: string | null;
}

export interface DeepHealth {
  /** The state of the whole workspace — the worst of the planes. */
  status: 'ok' | 'degraded';
  /** The state of each plane, on its own. */
  planes: Record<string, PlaneHealth>;
  /** The database of the data plane, which is asked in place. */
  database: {
    connected: boolean;
    modelsSynced: number;
    addonsLoaded: number;
  };
  /** How long the data plane has been up. */
  uptimeSeconds: number;
  /** When this answer was made. */
  timestamp: string;
}

/**
 * The state of the edge worker.
 *
 * The edge is optional — a workspace that runs on its own has no edge —
 * so an address that is not set is not a fault. It is "not configured",
 * and it does not make the workspace degraded.
 */
async function probeEdge(): Promise<PlaneHealth> {
  const rawUrl = (process.env.CRAFT_EDGE_URL ?? '').trim();
  if (!rawUrl) {
    return {
      plane: 'edge',
      state: 'not-configured',
      configured: false,
      url: null,
      latencyMs: null,
      detail: null,
    };
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(rawUrl, { signal: controller.signal });
    return {
      plane: 'edge',
      state: res.ok ? 'ok' : 'degraded',
      configured: true,
      url: rawUrl,
      latencyMs: Date.now() - started,
      detail: res.ok ? null : `the edge answered with ${res.status}`,
    };
  } catch (err) {
    return {
      plane: 'edge',
      state: 'down',
      configured: true,
      url: rawUrl,
      latencyMs: null,
      detail: err instanceof Error ? err.message : 'the edge could not be reached',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The state of the compute sidecar.
 *
 * The sidecar is optional too — the workspace computes in TypeScript when
 * the sidecar is not there. So a sidecar that is not configured is not a
 * fault; a sidecar that is configured and does not answer is.
 *
 * The address is read here and not only from the bridge, because the
 * bridge took its address when it was made — and the answer of the
 * health has to be about the address the workspace is running with now.
 */
async function probeComputeSidecar(): Promise<PlaneHealth> {
  const rawUrl = (process.env.CRAFT_RUST_ENGINE_URL ?? '').trim();
  if (!rawUrl) {
    return {
      plane: 'compute-sidecar',
      state: 'not-configured',
      configured: false,
      url: null,
      latencyMs: null,
      detail: null,
    };
  }

  const report = await defaultComputeBridge.checkHealth();
  return {
    plane: 'compute-sidecar',
    state: report.rustReachable ? 'ok' : 'down',
    configured: true,
    url: report.rustUrl ?? rawUrl,
    latencyMs: report.latencyMs ?? null,
    detail: report.rustReachable
      ? null
      : (report.rustUrlError ?? 'the sidecar did not answer'),
  };
}

/**
 * Asks every plane how it is.
 *
 * The planes are asked at the same time — so a plane that is slow to
 * answer does not make the whole answer slow.
 */
export async function deepHealth(db: CraftDatabase): Promise<DeepHealth> {
  const [compute, controlPlane, coreServer, edge] = await Promise.all([
    probeComputeSidecar(),
    (async () => {
      const probe = await probeGoControlPlane();
      // A plane that is not configured is not a plane that is down — a
      // workspace that runs on its own has no control plane of its own,
      // and that is not a fault.
      const configured = probe.configuredUrl !== null;
      return {
        plane: 'control-plane',
        state: (configured ? (probe.reachable ? 'ok' : 'down') : 'not-configured') as PlaneState,
        configured,
        url: probe.configuredUrl,
        latencyMs: probe.latencyMs,
        detail: !configured
          ? null
          : probe.reachable
            ? null
            : (probe.urlError ?? 'the control plane did not answer'),
      };
    })(),
    (async () => {
      const probe = await probeCoreServer();
      const configured = probe.configuredUrl !== null;
      return {
        plane: 'core-server',
        state: (configured ? (probe.reachable ? 'ok' : 'down') : 'not-configured') as PlaneState,
        configured,
        url: probe.configuredUrl,
        latencyMs: probe.latencyMs,
        detail: !configured
          ? null
          : probe.reachable
            ? null
            : (probe.urlError ?? 'the core server did not answer'),
      };
    })(),
    probeEdge(),
  ]);

  const health = db.getHealth();
  const database = {
    connected: health.database.connected,
    modelsSynced: health.database.modelsSynced,
    addonsLoaded: health.database.addonsLoaded,
  };

  const planes: Record<string, PlaneHealth> = {
    database: {
      plane: 'database',
      state: database.connected ? 'ok' : 'down',
      configured: true,
      url: null,
      latencyMs: null,
      detail: database.connected ? null : 'the database of the data plane is not answering',
    },
    computeSidecar: compute,
    controlPlane,
    coreServer,
    edge,
  };

  // The state of the whole is the worst of the planes.
  //
  // A plane that is not configured is not a fault — a workspace that runs
  // on its own has no edge and no sidecar, and that is not degraded.
  const worst = Object.values(planes).reduce<PlaneState>((soFar, plane) => {
    if (plane.state === 'down') return 'down';
    if (plane.state === 'degraded') return soFar === 'down' ? 'down' : 'degraded';
    return soFar;
  }, 'ok');

  return {
    status: worst === 'down' || worst === 'degraded' ? 'degraded' : 'ok',
    planes,
    database,
    uptimeSeconds: health.runtime.uptimeSeconds,
    timestamp: new Date().toISOString(),
  };
}
