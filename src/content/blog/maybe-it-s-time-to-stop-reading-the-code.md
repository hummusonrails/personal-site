---
title: "Maybe it's time to stop reading the code?"
date: '2026-12-31'
summary: >-
  This week I shipped an app in a programming language I don't know. I looked over the architecture before it went out and it looked sound, but I didn't read the code line by line. The language is
tags:
  - slug: posts
    collection: tags
authors:
  - default
alsoOn: 'https://x.com/hummusonrails/article/2138560814324056115'
images: 'https://pbs.twimg.com/media/Ha2xthGb0AAsm5u.jpg'
---

This week I shipped an app in a programming language I don't know. I looked over the architecture before it went out and it looked sound, but I didn't read the code line by line.

The language is [Blood](https://blood-lang.org/), and it had been public for eight days. At 10:20 on Wednesday morning I asked my agent whether an Arbitrum demo in it was even possible. By 11:15 we had the first commit of [First Blood](https://github.com/hummusonrails/first-blood), with a Solidity contract, a matcher written in Blood, a website and a test suite that passed. It sends one event onchain and races two feeds to see which reports it first.

![](https://pbs.twimg.com/media/Ha2xtqGbcAA4_GZ.jpg)

I work in blockchain, where "don't trust, verify" is close to a religion, so not reading the code is maybe an odd thing to contemplate. But this week has me wondering whether we have it backwards. Maybe it's time to stop reading the code, and maybe crypto is the industry that can go first.

## We already tried reading it

One of the first DAOs was called The DAO. It was an investment fund on Ethereum, launched in 2016 and run by a smart contract: you sent it ETH, got tokens back and voted on which projects to fund. It raised about 12 million ETH.

The code was public, and the team behind it said one of the best security companies in the world had audited it. People were still reading it in June, when one of them noticed that a payout could call back into itself and pay again. The team looked and saw that the part in question held no ether, so on June 12 they [wrote that no funds were at risk](https://medium.com/ursium-blog/no-dao-funds-at-risk-following-the-ethereum-smart-contract-recursive-call-bug-discovery-29f482d348b). Five days later someone used the same kind of call [in the function for splitting off from the fund](https://blog.ethereum.org/2016/06/17/critical-update-re-dao-vulnerability) and took 3.6 million ETH, [about a third of everything it had raised](https://www.sec.gov/files/litigation/investreport/34-81207.pdf).

![](https://pbs.twimg.com/media/Ha2xt20bMAAL7y-.png)

The rule the fund needed was that nobody gets paid twice. People went through the contract looking for problems, found this exact kind of bug and still missed the place where it mattered, because following every order in which a contract can be called is a miserable job for a person.

In November @rauchg wrote that most human-made software was slow, vulnerable and "under-specified and incorrect", and that AI will rewrite it, prove it and harden it. More than 350,000 people have seen that post, and crypto has ten years of losses to back up the first half of it.

<blockquote class="twitter-tweet" data-dnt="true"><a href="https://x.com/i/status/2118166970273292299">Post on X</a></blockquote>

## Why crypto might go first

Most software can't tell you what correct means. Nobody can write down the one rule that makes a photo app right. A vault can: it never pays out more than it holds. A token can too, because the balances always add up to the supply. Those are rules a machine can check on every change, thousands of times, without getting tired or assuming somebody else already looked.

The chain also provides you the test environment. While I was building First Blood, my agent made a local copy of Arbitrum Sepolia and bought a Fast Feed ticket from the deployed contract with tokens it had made up. The approval, the deposit and the purchase all ran through the real contract code, and none of it left my laptop.

## Where Blood comes in

People call this way of working a software factory: agents write the code and run the checks, and people decide what the checks are. Kit Langton, who created Blood, [describes it as](https://news.sulat.com/2026/12/24/kit-langton-blood-interview/) "we don't read the code, we don't write the code, give or take". He says agents get stuck waiting for tests, merges and compiling, so Blood is built to answer them quickly.

An agent gets to the right answer by trying things, so the time it takes to hear "no" decides how many things it can try. On my laptop, Blood checks the types in First Blood's matcher 36 milliseconds after an edit, and rebuilds it and runs its tests in 736 milliseconds.

![](https://pbs.twimg.com/media/Ha2xuDUaQAAMNcu.png)

When something is wrong, the error arrives with the fix in it:

```
type_mismatch: expected `i64`, found `u64`: convert it with `.to_i64()`
```

I got to watch what that does for performance. At 10:43 my first benchmark had Blood losing to a TypeScript version that throws out irrelevant messages before parsing them. By 11:00 the agent had rewritten one scan over the bytes and cut Blood's time per message in half. In the version I shipped the two are level on a busy feed, and both are more than six times faster than parsing every message.

![](https://pbs.twimg.com/media/Ha2xuPxbUAAMJTQ.png)

Blood also ships with a [model checker](https://github.com/anomalyco/blood/tree/dev/pkg/verify), which I'd like to see more onchain developers try. You describe the states a system can be in, the actions people can take and the rule that has to hold, and it works through the combinations looking for one that breaks it. For a fund like the one in 2016 the rule is that nobody gets paid twice, and a failure would come back as the exact list of calls that did it. It checks the model you wrote and not the Solidity itself, so the contract still needs its own tests.

## Where to start with your onchain software factory

I'd start with everything around the contracts: the indexers, the bots, the monitoring, the programs that read thousands of messages and act on three of them. First Blood's matcher is one of those. It compiles to a WebAssembly module that imports nothing, so it has no way to open a connection or reach my wallet, and if the agent got something wrong in there I'd get a wrong match.

I wouldn't use Blood near a contract that holds funds yet. It's still pre-alpha, its [security policy](https://github.com/anomalyco/blood/blob/dev/.github/SECURITY.md) says the compiler still accepts some unsafe programs, and its cryptography hasn't been audited.

If this is where we're headed, what's left for us is deciding what must never happen and writing it down precisely enough for a machine to check, before the agent writes any code. On First Blood I spent my time on how the pieces fit together, and left the line by line part to the tests.

You can [run First Blood in your browser](https://hummusonrails.github.io/first-blood/) without a wallet. The matcher is [105 lines of Blood](https://github.com/hummusonrails/first-blood/blob/main/engine/main.blood), if you'd like to read them line by line before I do.
