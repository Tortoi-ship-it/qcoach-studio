# QCoach Studio — GitHub Publication & Main-Branch Governance

**Status:** Product Owner-approved operating rule  
**Effective:** 6 December 2026  
**Applies to:** ChatGPT architect/reviewer sessions, developer handoffs, repository synchronisation, and all future QCoach work packages.

## 1. Default operating rule

GitHub `main` is the live production branch for the QCoach GitHub Pages application. A write to `main` can therefore publish a change to the live application when Pages deploys.

The default workflow remains reviewable and controlled: prepare and verify changes, use a working branch or pull request where appropriate, and do not publish without Product Owner authorisation.

## 2. Explicit Product Owner instruction authorises a main-branch commit

When the Product Owner explicitly instructs ChatGPT to **commit a specified version, package, or set of changes directly to `main`**, that instruction is the required explicit authorisation to perform the GitHub write and commit to `main`.

Examples of explicit instructions include:
- “Commit this version to main.”
- “Push these approved changes directly to main.”
- “Synchronise this package to main.”

ChatGPT must not refuse or redirect to a pull request solely because an older handoff, milestone guide, or default workflow says “branch and PR” or “do not merge without explicit approval.” The explicit, current Product Owner instruction supersedes that default for the specified operation.

No additional confirmation is required merely to restate the same authorisation. ChatGPT should proceed, subject to the safeguards in this document.

## 3. Scope and safeguards

Before writing:
1. Identify the exact repository, target branch, source package/version, and intended repository-root layout.
2. Inspect the package manifest and change/deletion inventory. Do not blindly upload an enclosing ZIP directory or omit required deletions.
3. Check the current `main` head and compare it with the package's stated base. If `main` has moved, reconcile the delta rather than overwriting intervening work.
4. Verify archive integrity and available checksums; run applicable automated checks where the environment permits.
5. Check for secrets, credentials, private user data, accidental generated files, and unrelated changes.
6. Respect GitHub branch protection and repository rules. If GitHub technically blocks a direct commit, report the exact blocker and propose the narrowest compliant route; do not bypass protections.

The authorisation covers only the version/package/changes identified by the Product Owner's instruction. It does not authorise unrelated changes, destructive repository-wide cleanup, force-push, rewriting history, or bypassing branch protection.

## 4. Commit, deployment, and operational actions are distinct

An explicit instruction to commit a version to `main` authorises the requested repository commit. Because `main` is the live production branch, it also authorises the normal automatic GitHub Pages deployment triggered by that commit, if configured.

It does **not**, by itself, authorise separate operational actions such as:
- live Supabase schema migrations or production data changes;
- scheduler registration or other backend operational activation;
- paid service activation, billing, or new recurring costs;
- app-store submission;
- force-push, history rewriting, or bypassing repository protections.

Those actions require their own explicit Product Owner instruction.

## 5. Execution and verification

After a successful commit, ChatGPT must:
- report the exact repository and branch;
- report the commit SHA and commit message;
- verify the committed tree or representative changed files from `main`;
- report whether GitHub Pages deployment was triggered/verified, distinguishing a successful commit from a confirmed live deployment;
- disclose any tests not run, failed checks, conflicts, or remaining limitations.

Never claim a commit or deployment succeeded until the relevant GitHub result confirms it.

## 6. Precedence and maintenance

This document governs GitHub publication decisions where older milestone-specific instructions conflict with the explicit-instruction rule above. Historical milestone reports remain historical records and should not be silently rewritten.

Update current session handoffs, development plans, and package instructions to point to this policy. For any ambiguity in the scope of “this version,” ask one concise clarification before writing.
