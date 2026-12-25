---
title: "What quantum computing means for Arbitrum developers"
date: '2026-12-07'
summary: >-
  The news broke of an ambiguously worded announcement of a significant threat to the encryption that underpins the internet from a consortium of companies that normally don't put out joint statements
tags:
  - slug: blockchain
    collection: tags
authors:
  - default
alsoOn: 'https://x.com/hummusonrails/article/2129969475458056441'
images: 'https://pbs.twimg.com/media/HY8r7x6b0AEdQfs.jpg'
---

The news broke of an ambiguously worded announcement of a significant threat to the encryption that underpins the internet from a consortium of companies that normally don't put out joint statements and my first thought was what does this mean for us as builders?

Is there anything actionable in this statement? A new patch we can apply to a library? A new precaution to take? Yet, there was nothing of that sort at all.

I had so many questions at that point, and I know I wasn't alone. Over the weekend, I've read and reviewed what this means for us as builders on Arbitrum, and there's a lot to say. So let's get into it.

## The threat is not one thing

The [joint statement](https://x.com/Cloudflare/status/2128331729010115041) came out on December 3 and called for an accelerated transition to NIST post-quantum cryptography standards. Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI and Oracle backed it.

<blockquote class="twitter-tweet" data-dnt="true"><a href="https://x.com/Cloudflare/status/2128331729010115041">Cloudflare on X</a></blockquote>

Cloudflare CEO Matthew Prince said, ["Yes, we were briefed on something. Yes, it's a big deal,"](https://x.com/eastdakota/status/2128329678633287903) while saying the details couldn't yet be shared. Offchain published its [Arbitrum transition plan](https://x.com/Offchain/status/2128900230288654493) the following day.

![](https://pbs.twimg.com/media/HY8r79aasAAYwdH.jpg)

Offchain says no disclosed result currently enables someone to forge Arbitrum transactions or steal funds. Its plan also quotes the Office of the National Cyber Director and the NSA alongside CISA: the advances "do not present an immediate and widespread threat."

So nothing is broken today. Getting ready is still a job, and how much of it lands on Arbitrum depends on two separate questions: who can sign a transaction, and who wins a dispute. Those are the two places where a break would let someone move funds they shouldn't. The second is settled by Arbitrum's fraud-proof game. Validators post claims about the chain's state to Ethereum, and anyone who disagrees can challenge them. The game then uses hash-based commitments to decide which claim is right. The surrounding system also depends on signatures and Ethereum components that need post-quantum replacements.

## What a fraud proof actually checks

I remember the first time I tried to explain how fraud proofs work to a developer not familiar with the entire concept. After several attempts to land a spark of recognition what finally stood out was the classic phone book binary search example.

Granted he was not a Gen Z developer so perhaps I would've lost him on the "phone book" if he was, but for this fellow millennial dev, he was well acquainted with binary search due to all the exercises he had prepared over his career for whiteboarding at interviews. Narrowing down through binary search to the right phone book record is the classic example that was used in countless interviews.

A fraud proof here works similarly, except instead of phone records we're dealing with disagreements over what happened on a block. The validators keep on narrowing down the disagreement in half until they eventually disagree on exactly one instruction, and only that one instruction is run to see who is right.

Every single step in that fraud proof process is checked with hashes, not signatures.

That matters, because hashes hold up well against quantum attacks.

Here's how that plays out on Arbitrum. The claim a validator posts to Ethereum is called an assertion, and it describes the state of an Arbitrum chain. A second validator that arrives at a different result can challenge it.

The parties commit to execution histories using Merkle roots, which are themselves hashes. During a dispute, they provide proofs against those commitments so the parent-chain contracts can check that each claim belongs to the history previously committed.

The dispute protocol that runs all of this is [BoLD](https://docs.arbitrum.io/how-arbitrum-works/bold/gentle-introduction), short for Bounded Liquidity Delay, and it lets anyone validate an Arbitrum chain. It narrows the disagreement across three levels. The first bisections locate the disputed Arbitrum block. The next level narrows execution inside that block to a big-step range, which the BoLD overview puts at 2^23 WASM instructions.

Further bisections isolate one instruction. The parent-chain contract then emulates that WASM step and checks the resulting state against the submitted proof. Ethereum doesn't have to run the whole disputed history to evaluate the instruction.

The one-step proof also doesn't end the challenge by itself. Under BoLD's rules, the assertion still needs to be confirmed through the protocol's timers. The [technical deep dive](https://docs.arbitrum.io/how-arbitrum-works/bold/bold-technical-deep-dive) walks through how time moves from the proven edge back up to the assertion.

## Why hashes change the calculation

The world is resting on the back of a giant turtle. Do you know what the turtle is resting on? Another turtle. What about that turtle? Yet another turtle. In fact, it's turtles all the way down.

While, the world does not literally sit on the back of a turtle, as far as we know, perhaps we can say that the future of blockchain security is just hashes all the way down. And in fact those hashes may be the answer to the future quantum based threats we saw referenced last week.

Not every kind of cryptography is equally exposed. Elliptic curves, the math behind today's account signatures, are what a large enough quantum computer would break. Lattices sit under many of the post-quantum replacements, and a theoretical result published last week put that math under scrutiny. Hashes rest on the simplest and best-studied assumptions of the three.

![](https://pbs.twimg.com/media/HY8r8MQbAAA7kYS.jpg)

The reason is how differently quantum attacks treat elliptic curves and hashes. Hashes hold up much better: [Ed Felten](https://x.com/EdFelten/status/2128603149435019775), Offchain's co-founder and chief scientist, says the best known quantum attacks give only a limited speedup against hashes, and longer outputs can offset it.

<blockquote class="twitter-tweet" data-dnt="true"><a href="https://x.com/EdFelten/status/2128603149435019775">Ed Felten on X</a></blockquote>

That's a property of how Arbitrum proves things, and not every proof system shares it. As Ed points out [later in the same thread](https://x.com/EdFelten/status/2128603155021631553), many validity-proof systems shrink their proofs with SNARKs, which often rely on elliptic curves. Arbitrum's fraud-proof game needs neither elliptic curves nor a trusted setup. That doesn't make it immune to every conceivable attack, and the systems that submit transactions to Ethereum still need an upgrade.

## The pieces that still need an upgrade

Offchain names three pieces that still rely on quantum-vulnerable cryptography. The first is account signatures, which use elliptic curves today. The other two come from Ethereum: validators' transactions to Ethereum use ECDSA signatures, and Ethereum blob commitments use KZG. Offchain says Ethereum is working to replace those with hash-based alternatives, which Arbitrum will adopt.

![](https://pbs.twimg.com/media/HY8r8aTbgAAxcUT.jpg)

For account signatures, Offchain's leading candidate comes from the SPHINCS family, which is hash-based rather than lattice-based. Post-quantum signatures are much larger than today's, so putting them into a rollup batch increases the data a chain must handle. Offchain is working on compressing a batch's signatures into a single proof to keep those costs manageable. That work is in progress.

If you're wondering what to do about all of this right now, I'd think about the project you are working on today. Offchain has identified account signatures as one leading area that still is vulnerable to quantum based attacks, and every single account will eventually need an upgrade.

That seems like a lot of work, and honestly it will be. But, one thing you can do today can make it a little easier on yourself, start using smart accounts, which through account abstraction already are flexible in their signature schemes. This means a later quantum proof signature can be swapped in and bring you less work to do when it becomes crunch time.

If you already use a smart account, you can see where that swap would happen. The [ZeroDev account abstraction demo](https://blog.arbitrum.foundation/account-abstraction-demo-with-zerodev/) on the Arbitrum Foundation blog creates a Kernel smart account with an ECDSA validator, set when the account is created. That's the piece a post-quantum validator would replace.

A smart account's flexibility depends on its implementation. Check whether its validation logic can be upgraded and who has permission to make that change.

## Upgrade with Ethereum

Offchain's intended path aligns Arbitrum with Ethereum so wallets can implement the post-quantum upgrade once for both networks. The Arbitrum DAO decides upgrades to Arbitrum One.

That hasn't stopped calls to leave Ethereum altogether. Offchain co-founder [Steven Goldfeder](https://x.com/sgoldfed/status/2129343392421400955) answered those directly: some are "declaring the need to replace the L1, this is simply not true."

<blockquote class="twitter-tweet" data-dnt="true"><a href="https://x.com/sgoldfed/status/2129343392421400955">Steven Goldfeder on X</a></blockquote>

Markets may react to fear and panic, but we as builders need to move more deliberately and with more intention. If you are building an application to last beyond a single hype cycle then you need to choose infrastructure that enables that sort of durability regardless of whatever challenge may arise.

The Ethereum and Arbitrum community has been working on big problems for a long time, and the quantum threat is not a new one. What is new is perhaps the timeline of when we need to adapt, but not the problem itself.

The solutions are being worked on, the blast radius of the threat is known, and while it warrants a lot of concern and planning, it does not warrant panic. Continue following and staying up to date on what you need to do, be agile in your application, and you will be able to continue building resilient applications that serve your users where they already are.

## Map where your app signs

Nothing in your app has to change today, and you can still find out where the work will land. Start with the project you're building now:

- List which accounts sign for your users: EOAs, smart accounts, or both.
- Find every contract that checks a signature with a hardcoded ecrecover.
- Note the flows that depend on signed messages, like permits or gasless relays.
- Check who can change the validation logic in the smart accounts you use.
That list is the part of your app that waits on the account upgrade. The dispute protocol underneath it already runs on hashes, and the BoLD overview follows one dispute from the first bisection down to the one-step proof.

See how BoLD settles a dispute by discovering more in the [Arbitrum docs](https://docs.arbitrum.io/how-arbitrum-works/bold/gentle-introduction).
