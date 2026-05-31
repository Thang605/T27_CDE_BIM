# BRIEFING — 2026-05-30T22:16:32+07:00

## Mission
Orchestrate the implementation of selection highlight, React hook fixes, and layout bug fixes in CDE-OpenBIM.

## 🔒 My Identity
- Archetype: Project Orchestrator
- Roles: orchestrator, user_liaison, human_reporter, successor
- Working directory: c:\Dropbox\CDE-OpenBIM\.agents\orchestrator
- Original parent: main agent
- Original parent conversation ID: 3cb1a15d-fea7-4b5a-8df0-11271cabbf33

## 🔒 My Workflow
- **Pattern**: Project
- **Scope document**: c:\Dropbox\CDE-OpenBIM\PROJECT.md
1. **Decompose**: Identify project modules, features, dependencies, and decompose into milestone tasks (each delegated to subagents or sub-orchestrators).
2. **Dispatch & Execute**:
   - **Direct (iteration loop)**: Explorer -> Worker -> Reviewer -> gate
   - **Delegate (sub-orchestrator)**: Spawn a sub-orchestrator for complex milestones.
3. **On failure** (in this order):
   - Retry: nudge stuck agent or re-send task
   - Replace: spawn fresh agent with partial progress
   - Skip: proceed without (only if non-critical)
   - Redistribute: split stuck agent's remaining work
   - Redesign: re-partition decomposition
   - Escalate: report to parent (sub-orchestrators only, last resort)
4. **Succession**: Self-succeed at 16 spawns. Write handoff.md, spawn successor.
- **Work items**:
  1. Initialize project planning and PROJECT.md [done]
  2. Implement Milestone 1: ISO 19650 Document Workflow [done]
  3. Implement Milestone 2: GIS Map Integration [done]
  4. Implement Milestone 3: 3D Viewer Markup Tools [done]
  5. Implement Milestone 4: First-Person Walk Mode & 3D ViewCube [done]
  6. Implement Milestone 5: E2E Testing & Final Verification [done]
  7. Implement Milestone 6: Selection Highlight & UI/Hook Fixes [in-progress]
- **Current phase**: 4
- **Current focus**: Milestone 6: Selection Highlight & UI/Hook Fixes

## 🔒 Key Constraints
- NEVER write, modify, or create source code files directly.
- NEVER run build/test commands yourself — require workers to do so.
- You MAY use file-editing tools ONLY for metadata/state files (.md) in your .agents/ folder.
- Forensic Auditor verifications must be performed for each milestone.
- Hard veto if Forensic Auditor reports integrity violation.
- Never reuse a subagent after it has delivered its handoff — always spawn fresh.

## Current Parent
- Conversation ID: 3cb1a15d-fea7-4b5a-8df0-11271cabbf33
- Updated: yes

## Key Decisions Made
- Use Project Pattern to implement selection highlight, fix hook violations, and resolve draggable sidebar panel overlap issues as Milestone 6.

## Team Roster
| Agent | Type | Work Item | Status | Conv ID |
|-------|------|-----------|--------|---------|
| explorer_m6_1 | teamwork_preview_explorer | Explore selection highlight in 3D canvas | pending | dcc906af-ba70-4a68-84d9-d3eb2b35c88e |
| explorer_m6_2 | teamwork_preview_explorer | Explore React hook violations in components | pending | 0d77afbf-0ccb-4d5f-81ec-f238547f8d11 |
| explorer_m6_3 | teamwork_preview_explorer | Explore sidebar draggable panels and overlap | pending | 70b19328-1214-4cfe-ba58-211ba9b3218e |

## Succession Status
- Succession required: no
- Spawn count: 3 / 16
- Pending subagents: dcc906af-ba70-4a68-84d9-d3eb2b35c88e, 0d77afbf-0ccb-4d5f-81ec-f238547f8d11, 70b19328-1214-4cfe-ba58-211ba9b3218e
- Predecessor: 2a94115f-9d6d-47f4-9978-e899bbc65e57
- Successor: not yet spawned

## Active Timers
- Heartbeat cron: 9f9d3518-cad1-4f7e-90b8-345ce04d0e0f/task-35
- Safety timer: 9f9d3518-cad1-4f7e-90b8-345ce04d0e0f/task-57
- On succession: kill all timers before spawning successor
- On context truncation: run `manage_task(Action="list")` — re-create if missing

## Artifact Index
- c:\Dropbox\CDE-OpenBIM\PROJECT.md — Global index, architecture, milestones, interfaces
- c:\Dropbox\CDE-OpenBIM\.agents\orchestrator\original_prompt.md — Verification of original user request
- c:\Dropbox\CDE-OpenBIM\.agents\orchestrator\progress.md — Liveness signal and checkpoint
- c:\Dropbox\CDE-OpenBIM\.agents\orchestrator\plan.md — Project plan and milestones
- c:\Dropbox\CDE-OpenBIM\.agents\orchestrator\context.md — Environment context
