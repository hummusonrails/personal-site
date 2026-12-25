---
title: "Codex Cloud can open a browser now. I let it play the game it built."
date: '2026-12-01'
summary: >-
  Codex can now use a browser and a desktop in Codex Cloud. Codex can open your app on its cloud computer to build and test features or reproduce bugs, and you can try the app yourself through a private
tags:
  - slug: posts
    collection: tags
authors:
  - default
alsoOn: 'https://x.com/hummusonrails/article/2127791113121796397'
images: 'https://pbs.twimg.com/media/HYdut2YacAA4bVA.jpg'
---

Codex can now use a browser and a desktop in Codex Cloud. Codex can open your app on its cloud computer to build and test features or reproduce bugs, and you can try the app yourself through a private preview link or over SSH.

![Hummus Rush starts at zero points with 30 seconds on the clock. Players swipe ingredients and avoid tahini jars.](https://pbs.twimg.com/media/HYduuSuakAEBTLI.jpg)

I'm a Codex Ambassador, and the first thing I wanted to know was whether Codex could play something it had just built. So I asked it for a game, had it open the game in Chrome on the cloud computer, and gave it the first round.

## Start a Cloud Task

You can try this in any new Codex Cloud task. Choose **Work in** and then **Cloud**. If you're starting from scratch like I was, pick the Default environment, which lets you start without a repository. If you already have an app, pick the environment for that repo and use your own code instead.

Each cloud task gets its own workspace on its own cloud computer.

## Build Something You Can Play

My game is called Hummus Rush. Think Fruit Ninja with hummus ingredients. You have 30 seconds. Slice a lemon or a chickpea and you get a point. Slice a jar of tahini and you lose one.

Here's the full prompt I gave Codex. The highlighted part at the end is what uses the new cloud browser.

![Localhost on the Mac points to the Mac. In the cloud desktop, Chrome and the game server share a computer on port 3000.](https://pbs.twimg.com/media/HYduugEawAA4P9n.jpg)

Codex worked for three minutes and 13 seconds and came back with one line. Hummus Rush was running on port 3000 in Cloud Chrome, sitting on the start screen and waiting for a player.

![The cloud desktop shows the game running in a browser, with a Take over button below the screen.](https://pbs.twimg.com/media/HYduurvaAAARp6e.jpg)

## Whose localhost Is It?

Look at that address again: http://127.0.0.1:3000/. If I type it into Chrome on my Mac, I'm asking my Mac for the game. My Mac doesn't have it.

Codex started the server on the cloud computer. The Chrome it opened is running on that same machine, so localhost over there is the game. That's what makes the new browser useful: Codex can open the page right next to the server and check what actually rendered.

Chrome is just one app on that cloud desktop. If your task has Computer Use, Codex can work with the other desktop apps there too.

## Watch Codex, Then Take the Mouse

To see that screen, open **Desktop** in the task's side panel. From there you can watch Codex use the cloud computer. Click **Take over** and you get the mouse and the keyboard. Click **Return control** when you're done, and the app stays open the whole time.

This is what it looks like in OpenAI's launch demo, with Codex in control of a fighting game and the Take over button waiting at the bottom.

Browser and Computer Use aren't in every cloud task yet. OpenAI's docs say the controls you see depend on your app version, workspace, and environment. If you don't see Desktop in the side panel, check those first. [Browser and Computer Use in Codex Cloud](https://learn.chatgpt.com/docs/browser)

![The final prompt asks Codex to start the server, open the port in its cloud browser, and leave the game ready to play.](https://pbs.twimg.com/media/HYduuCdaUAAzTab.png)

## Desktop or a Private Preview

There's a second way to reach the app. When you want the game in its own tab on your laptop, use a private preview:

1. Ask Codex to start the server and tell you which port it's on.
1. If the port isn't listed, edit the task's environment. Under **HTTP Previews**, add the port, press Enter, select **Apply**, then select **Apply to this chat**.
1. Open the port under **HTTP Previews** in the task.
Only you can open that private HTTPS link, so it's not something to paste into a video description. Remove the port and the link stops taking new requests. If your environment has SSH access enabled, you can also open a terminal on the cloud computer from the desktop app. [Preview an app or connect over SSH](https://learn.chatgpt.com/docs/environments/cloud-environments#preview-an-app-or-connect-over-ssh)

I reach for Desktop when I want my hands on the same machine Codex is using, and the preview when I want the app in my own browser next to everything else I have open.

## Codex Plays the First Round

With the game waiting on the start screen, I gave Codex the first round and watched.

With 26 seconds left it had 4 points. At 13 seconds it was up to 20. With three seconds to go it had 30, and when the clock hit zero the board said Time's up with a final score of 34.

![Four screenshots show the score rising from 4 to 20 to 30 and then 34 as time runs out.](https://pbs.twimg.com/media/HYduu5taEAEKS3J.jpg)

The game was still open on the cloud desktop with a Play again button. The second round was mine to take from my Mac, in the same window.

## Try It With Your App

You don't need a game for this. Pick something in your app that you'd normally check by hand after a change, like the bug a user keeps reporting. Then end your prompt the way I ended mine:

```text
Start the server, tell me the port, and open the app in your cloud desktop browser. Leave it on the page I'm going to test.
```

Watch Codex work through it in Desktop and take over when you want to try it yourself. Open a private preview when you want it in your own browser.

I walk through the whole thing, including the round Codex played, in the video: 

![Ben points to the Hummus Rush start screen under the words “Codex Cloud controls Chrome.”](https://pbs.twimg.com/media/HYduvHOb0AAZ8Bc.jpg)
*https://www.youtube.com/watch?v=RUIlBLA8e6E*

I've got 34 points to beat.
