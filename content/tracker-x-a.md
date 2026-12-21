---
title: "What does a do in an X link?"
description: "How URLStrip handles the a parameter on standard X status links."
url: "/trackers/x-a.html"
---

# What does a do in an X link?

The post is identified by the number after /status/. The extra a field can appear when sharing a post from X. URLStrip treats it as share metadata on this route. Its presence alone does not tell us who shared the post or whether X changes the value with every copy.

## What stays

The post number and lang=en survive. The same letter can mean something else elsewhere. URLStrip does not apply this rule to twitter.com, a photo subpage such as /photo/1, or an unrelated site.

## Try a synthetic example

Before: `https://x.com/example/status/1234567890123456789?a=sample&lang=en`

After: `https://x.com/example/status/1234567890123456789?lang=en`

The [web cleaner](/clean-url.html) processes pasted links in your browser without visiting the destination. Opening the result still connects you to the site. It can see your IP address and may recognize a signed-in account. Removing a parameter does not make a visit anonymous.

[How YouTube si works](/trackers/youtube-si.html) | [URLStrip](/urlstrip.html)
