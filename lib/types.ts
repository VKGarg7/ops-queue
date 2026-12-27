export const SKILLS = ['api', 'ui', 'data', 'security'] as const;
export type Skill = (typeof SKILLS)[number];
export type Priority = 1 | 2 | 3;
export type UnassignedReason = 'no_matching_skill' | 'no_capacity';

export interface Agent {
  id: string;
  name: string;
  skills: Skill[];
  capacityPoints: number;
}

export interface NewRequest {
  title: string;
  priority: Priority;
  skill: Skill;
  effortPoints: number;
}

export interface RequestRecord extends NewRequest {
  id: string;
  createdAt: string;
  assignedAgentId: string | null;
  unassignedReason: UnassignedReason | null;
}

export interface QueueState {
  agents: Agent[];
  requests: RequestRecord[];
}

export interface AgentStatus extends Agent {
  usedCapacity: number;
  remainingCapacity: number;
}

export interface QueueView {
  agents: AgentStatus[];
  requests: RequestRecord[];
}

export interface AssignmentResult {
  requests: RequestRecord[];
  assignedCount: number;
  unassignedIds: string[];
  unassigned: { id: string; reason: UnassignedReason }[];
}
