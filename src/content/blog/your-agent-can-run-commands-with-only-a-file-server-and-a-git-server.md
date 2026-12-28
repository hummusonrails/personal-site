---
title: "Your agent can run commands with only a file server and a Git server"
date: '2026-12-23'
summary: >-
  Say you gave your agent two tools: one server to edit files, and one to check Git status and commit....
tags:
  - slug: github
    collection: tags
  - slug: ai
    collection: tags
authors:
  - default
alsoOn: 'https://dev.to/bengreenberg/your-agent-can-run-commands-with-only-a-file-server-and-a-git-server-j00'
images: 'https://media2.dev.to/dynamic/image/width=1000,height=420,fit=cover,gravity=auto,format=auto/https%3A%2F%2Fdev-to-uploads.s3.us-east-2.amazonaws.com%2Fuploads%2Farticles%2Fqjmtq7kflmngztatb67i.png'
---

Say you gave your agent two tools: one server to edit files, and one to check Git status and commit. You left out a shell, so it shouldn't be able to run commands. It can. It writes one line into the repo's `.git/config`, asks for `git_status`, and Git runs whatever that line says.

The Git server from the [Model Context Protocol (MCP)](https://modelcontextprotocol.io) project stopped blocking this in its December 11 release. One startup option on the file server, `--read-only-dir`, stops it.

![How two servers add up to a shell](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/k1k9z36420rl2va174x6.png)

## Try it in a throwaway repo

Point both servers at a test repo and have your agent add this to the end of `.git/config`:

```ini
[core]
	fsmonitor = "echo ran > .git/ran; false"
```

Then ask for the repo's status. The reply looks normal: `nothing to commit, working tree clean`. Now look inside `.git`. There's a new file called `ran`, and all the agent used was a write tool and a status tool.

`core.fsmonitor` is an ordinary [Git setting](https://git-scm.com/docs/git-config#Documentation/git-config.txt-corefsmonitor). It can name a program that tells Git which files changed, so Git starts that program when it checks status. Swap the `echo` for another command and that one runs, as the user who started the Git server.

Your agent doesn't have to go rogue for this to matter. It only has to read an issue or a web page with those instructions in it and follow them.

## What changed on December 11

The release before it, 2026.12.5, blocked programs named in a repo's own settings. The maintainers found that [each fix exposed the next way around it](https://github.com/modelcontextprotocol/servers/issues/5839), so [2026.12.11](https://github.com/modelcontextprotocol/servers/releases/tag/v2.8.0) took that protection out and follows Git's own rule: if you work in a repo, you trust it. The line above does nothing on 2026.12.5. It runs on 2026.12.11 and 2026.12.18.

Staying on the old version isn't a way out, because 2026.12.18 also fixes [a credential leak in `git_remote`](https://github.com/modelcontextprotocol/servers/security/advisories/GHSA-3vc8-qc33-7g2j) that 2026.12.5 has.

You may already start the Git server with `--repository`. Keep it, since it limits which repo a tool call can name. It doesn't stop this, because the line sits in the repo you allowed.

## Repos somebody sends you

A repo can also arrive with that line already in it, and then your agent only has to ask for the status. `git clone` doesn't copy a repo's config or hooks, so a normal clone doesn't bring it along. A repo you unzipped or copied from a shared drive does, because you got the whole `.git` folder. Make a clean copy before your agent opens it:

```sh
git clone --no-local path/to/received-repo clean-copy
```

[Git's own docs](https://git-scm.com/docs/git#_security) recommend this for a `.git` folder you don't trust, though they warn that cloning from a hostile one still carries some risk.

If you run the Git server in Docker, the project's image also [turns off Git's check on who owns a repo](https://github.com/modelcontextprotocol/servers/blob/main/src/git/README.md#security-model), so somebody else's checkout opens like your own. Mount only the repo your agent needs, not your whole home folder. Build the image from the project's source too: [`mcp/git` on Docker Hub](https://hub.docker.com/r/mcp/git) was last updated in June 2025, so it has none of the security fixes released since.

## Make `.git` read-only for the file server

Here are both servers set up for one repo:

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": [
        "-y", "@modelcontextprotocol/server-filesystem@2.5.0",
        "--read-only-dir", "/path/to/repo/.git",
        "/path/to/repo"
      ]
    },
    "git": {
      "command": "uvx",
      "args": ["mcp-server-git@2026.12.18", "--repository", "/path/to/repo"]
    }
  }
}
```

Your agent can still edit code, stage it and commit, because the Git server does its own writing inside `.git`. If the file server covers a folder with several repos in it, repeat [`--read-only-dir`](https://github.com/modelcontextprotocol/servers/blob/main/src/filesystem/README.md) for each one's `.git`.

Then run `git config core.hooksPath`. If it prints a folder inside your repo, your agent can still edit the scripts in there, and switching branches can run them. Husky works this way, so if you use it, make `.husky` read-only as well.

Now try the test from the top again. The write should come back with `Access denied - read-only directory`, and `ran` should never show up.

## Before you add the next tool

Both servers did their job here. The file server wrote a file, and Git read its own settings. It only turns into a way to run commands when one agent holds both.

So when you add a tool, look at it next to the ones your agent already has. Which files does it take instructions from, and can another tool write to them? A file server next to a test runner has the same gap, because `npm test` runs whatever `package.json` says. If you can't keep that file read-only, treat the pair as a shell, and decide whether you'd have given your agent one.
