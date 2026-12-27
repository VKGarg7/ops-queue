# Build Ops Queue from scratch

This guide explains the reference project after the assessment, not a candidate submission. Read the source files alongside the stages below.

## Step 1 — Set up Windows

Install the current Node.js 24 LTS release from https://nodejs.org and VS Code from https://code.visualstudio.com. Open PowerShell or Command Prompt and check:

```powershell
node --version
npm --version
```

If PowerShell blocks npm.ps1, use Command Prompt (or run `npm.cmd`). To run the delivered project, extract the ZIP, open the `ops-queue` folder in VS Code, open its integrated terminal, run `npm ci`, then `npm run dev`. Navigate to http://localhost:3000.

To practice the structure independently instead, create a new folder and initialize npm, then install the packages listed in the delivered package.json. You can also scaffold a Next.js TypeScript App Router project with create-next-app and replace the example page. The delivered package-lock.json fixes the package versions for reproducible installation.

## Step 2 — Understand how the project is organized

```text
ops-queue/
  app/
    api/
      agents/route.ts
      requests/route.ts
      assign/route.ts
    page.tsx
    layout.tsx
    globals.css
  data/
    seed.json
    store.json  (created on first API access)
  lib/
    types.ts
    validation.ts
    assignment.ts
    store.ts
    http.ts
  tests/
    assignment.test.ts
    validation.test.ts
    store.test.ts
  docs/
  package.json
  package-lock.json
  tsconfig.json
  next.config.ts
```

Next maps app/page.tsx to the home page. A route.ts in app/api/requests maps to /api/requests. Named GET and POST exported functions handle different HTTP methods.

Start with the types and pure assignment engine, then validation and storage, then route handlers, then UI. Test each layer independently.

## Step 3 — Define the TypeScript data model

Open lib/types.ts. An agent needs an ID, a name, a list of skills and total capacity. A request contains the business fields (title, skill, priority, effort), plus server-owned ID and createdAt.

Two nullable fields are key:

- assignedAgentId is null until allocation (e.g., "A2" means Dev is assigned).
- unassignedReason is null until a failed run. It becomes no_matching_skill or no_capacity.

Use a union type such as `type Priority = 1 | 2 | 3` to prevent accidentally assigning priority 0 in TypeScript. At runtime HTTP input is still untrusted; a TypeScript type does not validate JSON.

## Step 4 — Implement the algorithm (lib/assignment.ts)

Read the assignment contract first. The order of candidates is the most important thing. Do not assign simply to the first matching person.

### 4a. Count already used capacity

For every existing assigned request, increment a per-agent map by its effort points. Remaining capacity equals total capacity minus used capacity. Consider all assigned requests, not only the skill currently being processed.

### 4b. Sort pending requests

Filter for assignedAgentId === null. Then sort by priority ascending (1 earliest), createdAt ascending (timestamp), and ID ascending (tie-break).

The seed processing order is:
R101 → R103 → R105 → R102 → R106 → R107 → R108 → R104 → R109.

### 4c. Filter and choose

For every pending request:
1. Find agents whose skills include its skill.
2. If none match, assign no_matching_skill.
3. From skill matches, find agents with remaining capacity >= effort.
4. If none are eligible, assign no_capacity.
5. Otherwise choose the agent with the most remaining capacity after assignment. If equal, take the lowest ID.
6. Subtract effort and persist the assignment in the returned copy.

The exact walkthrough is:

| Request | Skill | Effort | Decision | Remaining A1/A2/A3 |
|---|---|---:|---|---|
| Start | — | — | — | 4/5/3 |
| R101 | api | 3 | A2 (Dev) | 4/2/3 |
| R103 | data | 2 | A3 (Mira) | 4/2/1 |
| R105 | security | 1 | no_matching_skill | 4/2/1 |
| R102 | ui | 2 | A1 (Anika) | 2/2/1 |
| R106 | api | 3 | no_capacity | 2/2/1 |
| R107 | ui | 2 | A1 (Anika) | 0/2/1 |
| R108 | data | 3 | no_capacity | 0/2/1 |
| R104 | api | 1 | A2 (Dev) | 0/1/1 |
| R109 | data | 1 | A2, lowest ID in tie | 0/0/1 |

Six assigned, three unassigned. Notice that one point is still available for Mira, but none of the old failed requests is eligible for that point. A second run cannot free capacity, and no assigned request is moved.

### 4d. Why use a pure function?

The engine takes agents and requests and returns new objects, without accessing disk, the network or React. This makes a test as easy as passing one agent and one request. It also separates your business rules from infrastructure.

Sorting pending requests costs O(R log R). Computing capacity and indexing agents by skill costs O(R + A) for the fixed skill set. A single scan per pending request costs O(R ? A) in the worst case.

## Step 5 — Validate API inputs (lib/validation.ts)

Never trust frontend validation. A caller can bypass the form.

- Accept only object bodies, not arrays or null.
- Trim the title and check length 3–120.
- Require numeric priority 1, 2 or 3.
- Require skill api/ui/data/security.
- Require an integer effort 1–5.
- Assign ID and UTC timestamp on the server.
- Return a meaningful 400 error instead of saving an invalid record.

The form also uses min/max/required constraints for immediate feedback, but the backend remains the source of truth.

## Step 6 — Persist data (lib/store.ts)

Copy seed.json into data/. When a request arrives, load store.json. If it doesn't exist, create it using the supplied seed, with null assignment and reason. On subsequent requests load the saved data.

Mutating operations read the latest state, change it, and atomically replace the file using a temporary file. A Promise queue serializes operations in one server process, preventing two simultaneous actions from overwriting each other's updates. The class takes configurable paths, so tests use an isolated temporary directory instead of changing demo data.

Important: never seed on every GET or restart. Doing that destroys user-added requests. Do not silently replace corrupt files.

## Step 7 — Implement backend route handlers

Open app/api/requests/route.ts.

GET reads the state and returns JSON. POST calls readJson and validates it via the store. It returns status 201 for creation. Bad JSON or invalid input maps to 400; other errors map to 500.

Open app/api/agents/route.ts to see the standalone agents endpoint. Open app/api/assign/route.ts to see how the POST handler calls the assignment engine through the store and returns the summary.

After starting the server, test with PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/api/requests
Invoke-RestMethod http://localhost:3000/api/agents
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/assign
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/requests -ContentType "application/json" -Body '{"title":"Fix mobile footer","priority":2,"skill":"ui","effortPoints":1}'
```

These POST commands modify local storage. Start from a fresh store to check the exact seed output.

## Step 8 — Build the frontend (app/page.tsx)

The dashboard is a client component, marked 'use client', since it uses React state and event handlers.

- useState stores the latest queue, selected filters, form fields, and loading/error/success states.
- useEffect loads the initial snapshot after mount.
- useMemo calculates the filtered requests without modifying the original queue.
- createRequest sends JSON in a POST request and replaces the local snapshot with the server response.
- runAssignment sends POST /api/assign and displays both the updated queue and summary.
- The capacity cards display derived agent capacity returned by the backend.
- Buttons are disabled during a mutation, and errors are visible.

Look at globals.css for the grid layout, table and priorities. Under 600px, table rows change to stacked cards with visible field labels. No component library or external asset is necessary.

## Step 9 — Automated tests

Run:

```bash
npm test
npm run typecheck
npm run build
```

The 15 tests cover:
- Missing skill and insufficient capacity;
- Highest remaining capacity and lowest-ID tie-break;
- Priority, timestamp, ID sorting;
- Previously assigned effort across skills;
- Exact capacity and failed-request handling;
- Idempotency, no input mutation and adding a request after assignment;
- Exact seed outcome;
- Input validation and malformed values;
- Initialization, persistence and concurrent operations.

When debugging a test, first write the smallest case that fails. Inspect the capacity map and sorted pending IDs before testing the UI.

## Step 10 — Manually verify the full flow

- Start with no store.json. Load the initial nine requests.
- Try priority P1 (three matching requests) and the assigned filter (initially none).
- Run assignment; six assigned and three unassigned.
- Verify Dev and Anika have no spare capacity, and Mira has one.
- Run again; zero new assignments.
- Create a valid UI request costing one point and run assignment; Mira gets it.
- Try an invalid title or out-of-range effort, then confirm the API rejects it.
- Restart the server and confirm it retained 10 records and prior assignments.
- Resize the browser to a narrow width and inspect all controls.

## Step 11 — Interview questions and answers

**Why not store remaining capacity directly?** Deriving it from current assignments avoids inconsistent counters.

**Why not maximize the total number of assigned requests?** The required algorithm is deterministic greedy allocation with a fixed priority order, not global optimization.

**Why use JSON?** Simplicity for a single local server, as allowed by the brief. SQLite transactions would be the next production-oriented step.

**What makes reruns idempotent?** Only unassigned requests are processed, existing requests consume their capacity, and a successful assignment cannot increase remaining capacity. Failed reasons are determined by the unchanged skills/capacity. Rerunning without additions therefore changes no state and assigns zero.

**What if multiple people click Run at once?** The store queues read–modify–write operations by file path in one Node process. Different independent server processes are outside this guarantee; that is where SQLite transactions would help.

**How do you know which rule failed?** If no skills matched, no_matching_skill; otherwise, if none can afford the effort, no_capacity.

**How would you release capacity?** A future completion status could determine which assigned efforts count as active. It is not in the assessment, so adding it now would change the problem.

