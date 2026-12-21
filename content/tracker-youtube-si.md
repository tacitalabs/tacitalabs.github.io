---
title: "What does si do in a YouTube link?"
description: "Remove YouTube share metadata without losing the playback position."
url: "/trackers/youtube-si.html"
---

# What does si do in a YouTube link?

A video shared from YouTube may include si. It is extra share information, not the video ID. On this short video URL, the ID is the part just after youtu.be/. Removing si does not remove the video selection.

## What stays

The t=42 field tells the player where to start. Deleting the entire query would lose that cue. URLStrip keeps the timestamp here. Do not assume that a field called si on another website is disposable.

## Try a synthetic example

Before: `https://youtu.be/Example1234?si=sample&t=42`

After: `https://youtu.be/Example1234?t=42`

The [web cleaner](/clean-url.html) processes pasted links in your browser without visiting the destination. Opening the result still connects you to the site. It can see your IP address and may recognize a signed-in account. Removing a parameter does not make a visit anonymous.

[How X a works](/trackers/x-a.html) | [URLStrip](/urlstrip.html)
