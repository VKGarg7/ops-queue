<div align="center">

# Ops Queue

**Triage incoming requests, match work to available agents, and see why a request is still waiting.**

![Next.js 16](https://img.shields.io/badge/Next.js-16-171717?logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)
![TypeScript 5](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Node.js 24 or later](https://img.shields.io/badge/Node.js-24%2B-387C44?logo=nodedotjs&logoColor=white)

[Quick start](#quick-start) · [Try the demo](#try-the-demo) · [Assignment rules](#assignment-rules) · [API](#api) · [Walkthrough](WALKTHROUGH.md)

</div>

> [!IMPORTANT]
> This learning reference was created after the original assessment was submitted. It is not an independent candidate submission and must not be presented as one.

[![Ops Queue desktop dashboard after the first assignment run](docs/queue-desktop.png)](docs/queue-desktop.png)

<details>
<summary>View the mobile dashboard</summary>

<img src="docs/queue-mobile.png" width="340" alt="Ops Queue on a narrow screen with requests displayed as cards">

</details>

## Quick start

Install **Node.js 24 or later** with npm. From the folder containing `package.json`, run

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The first API request creates `data/store.json` from the [sample data](data/seed.json). No database setup is required.

## Try the demo

Start with **9 requests** and **3 agents**. Filter by priority or assignment status to explore the queue.

| Action | What to look for |
| --- | --- |
| Select **Run assignment** | 6 requests get an agent. The other 3 show why they are waiting. |
| Run it again | 0 new assignments. Everyone keeps their work. |
| Add **Fix mobile navigation** with priority **2**, skill **UI**, and effort **1**. Run assignment again. | Mira takes the request using her last available point. |
| Restart the server | All 10 requests and 7 assignments are still there. |

### Why did three requests stay in the queue?

| Request | Reason | What happened |
| --- | --- | --- |
| R105 · Security review request | `no_matching_skill` | None of the three agents has the security skill. |
| R106 · API retry handling | `no_capacity` | Neither API agent has 3 points left when this request comes up. |
| R108 · Data cleanup | `no_capacity` | Neither data agent can take a 3-point request. |

A large request can wait while smaller ones go through. For example, **R104 · Add API filter** needs only one point, so it gets assigned even though the higher-priority R106 is still waiting.

> [!WARNING]
> To reset the demo, stop the server, delete only `data/store.json`, then restart and reload the dashboard. This permanently discards local changes. The original `data/seed.json` stays intact.

## Assignment rules

1. **Calculate capacity.** Subtract each agent's assigned effort from their total capacity. Existing assignments stay in place.
2. **Order pending requests.** Process priority 1 first, then 2, then 3. Within a priority, take the oldest request first and break ties by request ID.
3. **Find eligible agents.** Each agent must have the required skill and enough points for the entire request.
4. **Choose an agent.** Pick whoever would have the most capacity left after taking the work. Break ties by lexicographically smallest agent ID.
5. **Record the result.** Update the agent's available points or record why the request is waiting. Continue to the next request.

The [assignment algorithm](lib/assignment.ts) is deterministic and greedy. It makes one decision at a time without searching for a globally optimal allocation. Capacity stays in use because the demo has no completion action.

## API

All responses use JSON. Send request bodies with `Content-Type: application/json`.

| Method | Endpoint | Result |
| --- | --- | --- |
| GET | [`/api/agents`](app/api/agents/route.ts) | Agents with used and remaining capacity |
| GET | [`/api/requests`](app/api/requests/route.ts) | Agents and requests from the same snapshot |
| POST | [`/api/requests`](app/api/requests/route.ts) | HTTP 201 and the updated queue |
| POST | [`/api/assign`](app/api/assign/route.ts) | Updated queue, new assignment count, pending IDs and reasons |

### Create a request

```json
{
  "title": "Fix mobile navigation",
  "priority": 2,
  "skill": "ui",
  "effortPoints": 1
}
```

<details>
<summary>Validation and error responses</summary>

| Field | Accepted values |
| --- | --- |
| `title` | 3–120 characters after whitespace normalization |
| `priority` | Number equal to 1, 2, or 3 |
| `skill` | `api`, `ui`, `data`, or `security` |
| `effortPoints` | Integer from 1 to 5 |

The server generates the ID and UTC timestamp. It ignores unknown and server-owned fields. Numeric strings fail validation.

Malformed JSON or invalid values return HTTP 400 with an `error` message. Unexpected storage failures return HTTP 500.

</details>

<details>
<summary>Example response from the first assignment run</summary>

The full response also includes the current `agents` and `requests` arrays.

```json
{
  "assignedCount": 6,
  "unassignedIds": ["R105", "R106", "R108"],
  "unassigned": [
    { "id": "R105", "reason": "no_matching_skill" },
    { "id": "R106", "reason": "no_capacity" },
    { "id": "R108", "reason": "no_capacity" }
  ]
}
```

Before its first evaluation, a request has both a null assigned agent ID and a null reason. The dashboard displays **Not yet evaluated**.

</details>

## Development

| Command | Purpose |
| --- | --- |
| `npm test` | Run assignment, validation, and storage tests |
| `npm run typecheck` | Check TypeScript without emitting files |
| `npm run build` | Create a production build |
| `npm start` | Serve the production build locally |

The [reference verification report](docs/verification.txt) records 15 passing tests, type and build checks, desktop and mobile browser checks, and a server restart test.

### Explore the code

| Area | Files |
| --- | --- |
| Dashboard, filters, and form | [Page](app/page.tsx) · [Responsive styles](app/globals.css) |
| Request handling | [API routes](app/api/) · [Validation](lib/validation.ts) · [Shared types](lib/types.ts) |
| Queue logic | [Assignment](lib/assignment.ts) · [File storage](lib/store.ts) |
| Learning resources | [Tests](tests/) · [Step-by-step walkthrough](WALKTHROUGH.md) |

### Storage and scope

Run **one local Node.js process**. The store serializes updates per file within that process and renames a temporary file over the previous store after writing. It surfaces parsing errors so a damaged store is never silently reset.

The file store cannot coordinate multiple server processes or guarantee durability during power loss. For concurrent writers, consider SQLite transactions, constraints, and migrations.

This reference covers local triage and automatic assignment. Authentication, deployment, manual assignment, editing, and deletion are outside its scope.
