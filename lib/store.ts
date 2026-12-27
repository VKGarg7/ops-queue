import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { agentStatuses, assignRequests, queueView } from './assignment.ts';
import { validateNewRequest } from './validation.ts';
import type { Agent, QueueState, RequestRecord } from './types.ts';

type Seed = { agents: Agent[]; requests: Omit<RequestRecord, 'assignedAgentId' | 'unassignedReason'>[] };

// One shared queue in the local Node process, including across Next route modules.
const globalLocks = globalThis as typeof globalThis & { opsQueueLocks?: Map<string, Promise<unknown>> };
const locks = globalLocks.opsQueueLocks ??= new Map();

export class FileStore {
  readonly filePath: string;
  readonly seedPath: string;

  constructor(filePath = join(process.cwd(), 'data', 'store.json'),
              seedPath = join(process.cwd(), 'data', 'seed.json')) {
    this.filePath = filePath;
    this.seedPath = seedPath;
  }

  private async exclusive<T>(work: () => Promise<T>): Promise<T> {
    const previous = locks.get(this.filePath) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(work);
    locks.set(this.filePath, next);
    try {
      return await next;
    } finally {
      if (locks.get(this.filePath) === next) locks.delete(this.filePath);
    }
  }

  private async save(state: QueueState): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    const temporary = this.filePath + '.' + randomUUID() + '.tmp';
    try {
      await writeFile(temporary, JSON.stringify(state, null, 2) + '\n', { flag: 'wx' });
      await rename(temporary, this.filePath);
    } catch (error) {
      await unlink(temporary).catch(() => undefined);
      throw error;
    }
  }

  private async load(): Promise<QueueState> {
    try {
      return JSON.parse(await readFile(this.filePath, 'utf8')) as QueueState;
    } catch (error) {
      // A missing store seeds exactly once; corruption or permissions errors are not hidden.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const seed = JSON.parse(await readFile(this.seedPath, 'utf8')) as Seed;
      const state: QueueState = {
        agents: seed.agents,
        requests: seed.requests.map(r => ({
          ...r, assignedAgentId: null, unassignedReason: null,
        })),
      };
      await this.save(state);
      return state;
    }
  }

  async getAgents() {
    return this.exclusive(async () => {
      const { agents, requests } = await this.load();
      return agentStatuses(agents, requests);
    });
  }

  async getQueue() {
    return this.exclusive(async () => queueView(await this.load()));
  }

  async createRequest(input: unknown) {
    const fields = validateNewRequest(input);
    return this.exclusive(async () => {
      const state = await this.load();
      const request: RequestRecord = {
        ...fields,
        id: 'R-' + randomUUID(),
        createdAt: new Date().toISOString(),
        assignedAgentId: null,
        unassignedReason: null,
      };
      state.requests.push(request);
      await this.save(state);
      return { request, ...queueView(state) };
    });
  }

  async runAssignment() {
    return this.exclusive(async () => {
      const state = await this.load();
      const result = assignRequests(state.agents, state.requests);
      const changed = result.assignedCount > 0 || result.requests.some(
        (request, index) => request.unassignedReason !== state.requests[index].unassignedReason
      );
      state.requests = result.requests;
      if (changed) await this.save(state);
      return {
        ...queueView(state),
        assignedCount: result.assignedCount,
        unassignedIds: result.unassignedIds,
        unassigned: result.unassigned,
      };
    });
  }
}

export const store = new FileStore();
