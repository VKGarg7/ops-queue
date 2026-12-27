import type { Agent, AgentStatus, AssignmentResult, QueueState, QueueView, RequestRecord, Skill, UnassignedReason } from './types.ts';

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareRequests(a: RequestRecord, b: RequestRecord): number {
  return a.priority - b.priority ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
    compareIds(a.id, b.id);
}

export function agentStatuses(agents: readonly Agent[], requests: readonly RequestRecord[]): AgentStatus[] {
  const used = new Map<string, number>();
  for (const request of requests) {
    if (request.assignedAgentId !== null) {
      const id = request.assignedAgentId;
      used.set(id, (used.get(id) ?? 0) + request.effortPoints);
    }
  }
  return agents.map(agent => ({
    ...agent,
    usedCapacity: used.get(agent.id) ?? 0,
    remainingCapacity: agent.capacityPoints - (used.get(agent.id) ?? 0),
  }));
}

// Pure, deterministic greedy algorithm. No disk, HTTP or React dependencies.
export function assignRequests(agents: readonly Agent[], requests: readonly RequestRecord[]): AssignmentResult {
  // Share each status across skills so an assignment updates every matching list.
  const bySkill = new Map<Skill, AgentStatus[]>();
  for (const agent of agentStatuses(agents, requests)) {
    for (const skill of agent.skills) {
      const group = bySkill.get(skill);
      if (group) group.push(agent);
      else bySkill.set(skill, [agent]);
    }
  }
  const updated = requests.map(request => ({ ...request }));
  const pending = updated.filter(r => r.assignedAgentId === null).sort(compareRequests);
  const unassigned: { id: string; reason: UnassignedReason }[] = [];
  let assignedCount = 0;

  for (const request of pending) {
    const matching = bySkill.get(request.skill);
    let chosen: AgentStatus | undefined;
    for (const agent of matching ?? []) {
      if (agent.remainingCapacity < request.effortPoints) continue;
      // Every candidate pays the same effort, so comparing before deduction is equivalent.
      if (!chosen || agent.remainingCapacity > chosen.remainingCapacity ||
          (agent.remainingCapacity === chosen.remainingCapacity && agent.id < chosen.id)) {
        chosen = agent;
      }
    }

    if (!chosen) {
      request.unassignedReason = !matching ? 'no_matching_skill' : 'no_capacity';
      unassigned.push({ id: request.id, reason: request.unassignedReason });
      continue;
    }


    request.assignedAgentId = chosen.id;
    request.unassignedReason = null;
    chosen.remainingCapacity -= request.effortPoints;
    assignedCount++;
  }

  return { requests: updated, assignedCount, unassignedIds: unassigned.map(r => r.id), unassigned };
}

export function queueView(state: QueueState): QueueView {
  return {
    agents: agentStatuses(state.agents, state.requests),
    requests: [...state.requests].sort(compareRequests),
  };
}
