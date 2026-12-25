---
title: "Your MCP server can pass verification without the skill you shipped it for"
date: '2026-12-03'
summary: >-
  You ship an MCP server that serves skills: the SKILL.md instructions a client loads so its agent knows how your team does a job, like checking whether an order qualifies for a return before opening
tags:
  - slug: posts
    collection: tags
authors:
  - default
alsoOn: 'https://x.com/hummusonrails/article/2128429068555350031'
images: 'https://pbs.twimg.com/media/HYmy8eha8AAv3aS.jpg'
---

You ship an MCP server that serves skills: the SKILL.md instructions a client loads so its agent knows how your team does a job, like checking whether an order qualifies for a return before opening one. Your release job runs MCP Inspector's skills/list --verify and goes green. Until Inspector 2.17.0 came out on November 27, that green could mean your server was serving zero skills. [Inspector 2.17.0 release notes](https://github.com/modelcontextprotocol/inspector/releases/tag/2.17.0)

![“Empty MCP skills fail” above the Inspector error skills_empty and exit code 13.](https://pbs.twimg.com/media/HYmy9BVboAAWxR6.jpg)

The new release closes that case. It leaves a second gap open, and that one is yours to close: Inspector checks that the skills your server serves are well formed, and it has no way to know which skills you meant to ship.

## A missing skill fails quietly

A missing tool shows up fast. The agent calls it, the call errors, and someone files a bug.

A missing skill shows up as worse work. Say your support team's agent was supposed to check return eligibility first. The instructions that told it to check never reached it, so it opens the return anyway. Nothing errors. The answers drift, and you hear about it from a customer.

That leaves your release job as the one place you can catch it before it ships. If the check says verified, you ship.

## How a server ends up serving nothing

The TypeScript SDK's loadSkills skips any skill it can't load and serves the rest. Rename a skill folder without updating the name in its SKILL.md and that skill gets skipped with a warning. Point the loader at the wrong directory after a refactor and it finds nothing. Either way the server starts, answers skills/list with an empty list, and prints one line to its log. [TypeScript SDK skills guide](https://ts.sdk.modelcontextprotocol.io/v2/servers/skills.html)

Before 2.17.0, Inspector looked at that empty list and reported "Verified 0 skills and 0 files: no conformance errors." with exit code 0. It asked whether every skill it saw had passed, and with no skills to look at, the answer was yes. 2.17.0 checks for the empty list first and fails with exit code 13 and the error skills_empty. [Inspector change #3012](https://github.com/modelcontextprotocol/inspector/pull/3012)

Same server, same command, two versions of Inspector.

## Bump your pin

If your job pins Inspector at 2.16.0 or earlier, move it to 2.17.0. The same release fixes a security issue in the guard that blocks requests to cloud metadata addresses, so the upgrade buys you two fixes. [GHSA-v2gx-m79c-pvxj](https://github.com/modelcontextprotocol/inspector/security/advisories/GHSA-v2gx-m79c-pvxj)

![Both builds pass Inspector verification. The check for prepare-return succeeds with that skill installed and fails with print-label installed.](https://pbs.twimg.com/media/HYmy818aoAE6tYh.jpg)

If one of your servers is meant to serve no skills, allow exit 13 in that one job, for example with || [ $? -eq 13 ] after the command. Let it fail the build everywhere else.

## Check for the skill you promised

I ran the check against two builds of a small support desk server. One served prepare-return, the skill this release was meant to ship. The other served print-label, as if the wrong catalog had been packaged. Both passed Inspector 2.17.0 with "Verified 1 skill and 1 file" and exit 0, because both served a skill that conforms to the spec.

Inspector's job is conformance. Which skills belong in a release is a fact about your release, so your release job has to state it. --verify writes one JSON report per skill to standard output and its human summary to standard error, so you can save the reports and assert on them. [Inspector skill verification docs](https://github.com/modelcontextprotocol/inspector/blob/2.17.0/clients/cli/README.md#skill-verification---verify)

![With the same empty catalog, Inspector 2.16 exits 0 and 2.17 reports skills_empty and exits 13.](https://pbs.twimg.com/media/HYmy8ria4AA5EP7.jpg)

I ran both builds and the jq check on camera, so you can watch each step: [MCP Inspector 2.17 fails empty skills. The wrong skill still passes.](https://www.youtube.com/watch?v=PGXGYCHC54I)

## Add both checks to your release job

The Inspector command fails on an empty catalog and on any skill that doesn't conform. The jq line fails when the skill your release notes promise isn't served and verified. Add one jq line for each skill you ship.

The same gap sits in other checks you already run. A test that loops over whatever it found and passes when each item passes will also pass on the day your build ships nothing. Write down what you expect to see, and make the job fail when it isn't there.
