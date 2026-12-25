---
title: "My video meetings broke up for months. GPT-6.3 Astra didn't stop until it found out why."
date: '2026-12-15'
summary: >-
  For months, my video meetings on Google Meet kept breaking up. On Monday it got bad enough that we turned off our cameras, and the audio still cut out. GPT-6.3 Astra in Codex found the cause inside my
tags:
  - slug: ai
    collection: tags
authors:
  - default
alsoOn: 'https://x.com/hummusonrails/article/2132732789904867649'
images: 'https://pbs.twimg.com/media/HZj9JwqbsAAeetw.jpg'
---

For months, my video meetings on Google Meet kept breaking up. On Monday it got bad enough that we turned off our cameras, and the audio still cut out.

GPT-6.3 Astra in Codex found the cause inside my laptop. A small packet my laptop sent to itself took 1,097 ms to arrive, longer than a ping to a server on the internet at the same moment. Finding it took one persistent-mode session, seven and a half hours long.

OpenAI started [rolling out GPT-6.3 Astra](https://openai.com/index/introducing-gpt-6-3-astra/) in Codex on Friday and immediately the reaction was off the charts in what it could do. People shared incredible videos, new games and more.

@imikerussell gave it one of his YouTube videos and asked for a trailer. It went back to the video 32 times, wrote the music, then watched its own cut and fixed three mistakes.

@naufaldi spent more than 18 hours building a game with it, with 3D models from @tripoai and voices from @ElevenLabs.

![](https://pbs.twimg.com/media/HZj9J8DbwAAdPpK.png)

But I wanted to see if it could fix a problem nothing else could ever resolve for me.

## I asked it to fix my Wi-Fi

My first message was a screenshot of a speed test and this:

> I need you to diagnose my internet connection. My work meetings on Google Meet are jittery and unstable. You have full freedom to run a full assessment and make network changes.

The speed test showed about 58 Mbps each way, but latency jumped from 15 ms to 383 ms while the upload test ran. Running a cable downstairs wasn't practical at this moment (plans in the works to run cabling beginning of next year), so whatever we found had to work over Wi-Fi.

Codex couldn't wait for my next meeting to measure a bad connection, so it built a test of its own. A program on another device sent generated audio to my laptop over WebRTC. The receiver's concealedSamples counter showed how much audio it had to fill in when packets arrived late or went missing, and we could run that test as many times as we wanted.

We switched access points and Wi-Fi bands. The delays stayed. When Codex reported back on the first round with no conclusion, I wrote:

> That's where other diagnostics stopped. Don't end there. Keep pushing.

A few minutes later I had a meeting. When it ended, I came back and typed:

> This meeting was particularly bad. The audio was jittery and delayed almost the entire time, and the video stream came in like I was on a 56k dial up modem.

## The slowest packet never left my laptop

Codex added a test that skipped the network entirely. Every 25 milliseconds, my laptop sent a small UDP packet to itself. A typical one arrived in a tenth of a millisecond.

During one stall, three pings were running alongside it. The slowest replies took 934 ms from my access point, 938 ms from my router and 940 ms from a server on the internet. My laptop logged all three in the same millisecond. Two milliseconds later, the IPv4 and IPv6 loopback tests logged their slowest packets at 1,097 ms each.

All five were held up by the same thing, and it was inside the laptop.

In two earlier tests, all ten severe bursts of delay lined up with CPU spikes in the macOS application firewall. Codex counted 55,965 records in the operating system's network filter. Two browser network services held most of them: 32,661 belonged to Brave and 12,781 to Chrome.

## The fix came two minutes before a meeting

I gave Codex the go-ahead to restart those two network services, one at a time. Both browsers stayed open and the firewall stayed on. The whole laptop went offline for 69 seconds during the first restart and 85 seconds during the second.

We ran the tests again on the same Wi-Fi channel. The worst loopback delay fell from 1,097 ms to under 9 ms.

Lost packets alone would have pointed the wrong way: the receiver reported four in a roughly seven-minute audio test before the repair and ten in the same test after. Late packets matter as much as lost ones, and the receiver went from filling in about five seconds of audio to just over half a second.

A video test was still running when I checked the clock:

> I have a call in about two minutes. Pause until after. It sounds like we've found a promising path.

An hour later:

> The meeting just ended, and it was great. No issues at all.

## Then I asked why

My meetings were fixed, and I still wanted to know what had broken them. That evening I asked:

> Do you understand the underlying cause now? I want to understand the problem.

Codex picked an unrelated service on my laptop and read an hour of firewall logs. Between consecutive events for that service, it counted the browser events. In 2,897 of 2,898 intervals the count was exactly six.

Most of that activity was on UDP port 5353, where applications listen for multicast DNS, or mDNS. Several apps can hear the same question about a local name, so a browser can show up in the logs thousands of times by listening alone.

Codex checked public bug reports and read [Chromium's networking code](https://chromium.googlesource.com/chromium/src/+/cce6e710fdd39b2609a6614a7db35a4b265bcde4/services/network/network_context.cc#1757). Tabs can share a network context, including its mDNS listeners, and an isolated context opens its own set. In a clean browser profile, one WebRTC connection opened three IPv4 mDNS listeners. More connections and another tab in the same context left it at three. Two isolated contexts made six, and three made nine, the same count Codex had found in my Brave during the slowdown. Two browsers and a headless build of Chromium behaved the same way, which made a Brave-only leak less likely.

## We changed one number and the count doubled

Codex traced UDP through an older public version of the XNU kernel, the core of macOS. In socket_flows.c, the kernel looks up a flow on each socket by its addresses and ports, and the filter can keep a record for each flow.

With Brave down to three matching listeners, we sent the same [mDNS question](https://www.rfc-editor.org/rfc/rfc6762.html#section-5.1) about a made-up name from another device. The first question added three browser records. The same question from the same port left it at three. When we changed only the sender's port, the count jumped to six.

That kernel version checks for idle flows on a timer and limits how much it clears per pass. Our six records cleared in two batches. That afternoon, Brave still had 32,661 records half an hour after its last logged firewall event.

Codex left a listener running and waited. Later that night, 28 questions arrived from my router's address in 987 milliseconds, asking for the names of devices at 14 local IP addresses. Each one came from a different source port.

Three listeners and 28 source ports should make 84 browser records. We got exactly 84, and each service with a single matching listener gained 28. All 84 cleared on their own in about 65 seconds.

![](https://pbs.twimg.com/media/HZj9KQqa4AEG3MA.png)

## I still don't know whose bug it is

Codex's diagnosis is a performance problem in macOS network filtering, triggered by discovery traffic from my mesh router and amplified by Brave's listeners. My router asks a lot of questions, each one can create a record per listener, and that afternoon the records piled up faster than my laptop cleared them.

Whether that makes it a macOS bug, a Brave bug or the two of them together, I don't know yet. The original logs only named the receivers, so we couldn't prove who sent the earlier questions or tie the one-second stall to a specific line of code.

## Seven and a half hours in one session

What sold me on persistent mode was the part after the good meeting. When I asked whether this was a browser bug, Astra still had the socket counts from hours earlier and could test them against a clean profile, with my two meetings sitting in the middle of the same session.

![](https://pbs.twimg.com/media/HZj9KdIawAAs4Lm.png)

From my screenshot to its answer on the cause, the session ran 7 hours, 32 minutes and 45 seconds. That includes both meetings, time spent waiting for another burst, and the first draft of this article.

It used 176,646,142 tokens across 1,195 usage records. Of those, 174,649,769 were cached input, because earlier context gets counted again each time it's reused. That leaves 1,493,658 uncached input tokens and 502,715 output tokens.

## What runs on my laptop now

Codex also built a check into my personal assistant. It measures local delay, watches for the record buildup, and restarts the affected browser network service only when I'm away from the laptop and no meeting is coming up, since the restart takes the whole laptop offline for over a minute.

If your video meetings break up and your speed test looks fine, this is the prompt I'd start with:

> Can you reproduce the delay with a packet that never leaves my computer? Compare it with the network tests. Before changing anything, tell me what your theory predicts and design a test that could prove it wrong.
