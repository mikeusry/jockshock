# Repository instructions

## Routine releases

Standing owner approval covers scoped, low-risk, reversible PRs, merges, production deploys (including automatic deploys on merge) and safe rollbacks. Use the existing protected release path. Never push directly to main or bypass checks. New features, money, checkout, authentication, permissions, tenant boundaries, material customer-data changes, migrations, spend, destructive changes, business decisions, explicit holds and uncertain risk need specific owner approval. Apply the highest risk in the change.

- Work in isolation. Stage named files only. Check the affected entry point and run repository checks. Require passing checks on the exact PR head, independent cross-vendor review for substantive changes and all required approvals. Reuse valid results for unchanged code and configuration. Recheck affected work after a change.
- No employee testing, sample groups, staff sign-off or staged user pilots. Release to the authorized audience. Agents verify role-specific scenarios. Task handoffs do not gate release.
- Define a safe live check, observation window and recovery target before release. Verify the live revision, behavior and errors using permitted read-only evidence. For documentation, verify the default-branch content and applicable local entry points. Never test with real transactions or customer outreach. Report gaps honestly.
- On regression stop rollout, safely restore the last good state through the approved path and verify recovery. Escalate if recovery is risky or would undo unrelated work. Check automatic post-deployment Guardian results where configured. Never trigger Guardian manually.
- Remove only clean, unlocked, inactive task worktrees after verifying the work landed and no unique files, ignored work, other sessions or open PRs remain. Never force removal.
