---
title: "Clean a URL Online - Tacita Labs"
description: "Paste a URL and remove known tracking parameters locally in your browser. The URL you paste is not uploaded, logged, or sent to Tacita Labs."
url: "/clean-url.html"
styles:
  - "/urlstrip/tool.css?v=20261221.1"
scripts:
  - "/urlstrip/cleaner.js?v=20261221.1"
  - "/urlstrip/tool.js?v=20261221.1"
---

{{< eyebrow >}}URLStrip Web Tool{{< /eyebrow >}}

# Clean a URL Online

Paste a link below and URLStrip will remove known tracking parameters locally in your browser. Your URL is processed on this device. It is not uploaded, logged, or sent to Tacita Labs.

{{% card %}}

## URL to clean {#urlstrip-tool-heading}

Works with `http://` and `https://` links.

{{< urlstrip-tool >}}
{{% /card %}}

## What came off the link?

See [X’s a parameter](/trackers/x-a.html) and [YouTube’s si parameter](/trackers/youtube-si.html) for examples of what URLStrip removes and what stays.

## Privacy promise

This page loads URLStrip's public rule files and applies them with JavaScript in your browser. Cleaning happens on your device. The URL you paste into this tool is not sent to Tacita Labs.

## What this removes

The web tool loads the public v2 Stable cleaning rules, not Beta rules, and checks rule-file hashes before use. It applies supported ClearURLs-compatible and supplementary rules in JavaScript. Sharing a rule feed does not mean identical behavior or feature support across web and native apps. It can remove common campaign tags, click identifiers, affiliate parameters, email marketing parameters, social tracking parameters, and supported redirect wrappers.

It intentionally keeps parameters that appear necessary for the page to work. Not every query parameter is tracking.

## When to install the app

The web tool is good for one-off cleanup. Install URLStrip if you want cleaning built into your normal workflow:

- macOS and Windows clipboard cleaning
- iPhone and iPad Share Sheet support
- Safari extension support on iOS/iPadOS
- rule updates
- local stats and clearer visibility into what was removed

{{< button href="/download.html" style="primary" >}}Download URLStrip{{< /button >}}
{{< button href="/tracking-methodology.html" style="secondary" >}}How URLStrip classifies tracking{{< /button >}}

## Attribution

URLStrip uses a reviewed ClearURLs-compatible rule bundle plus Tacita Labs supplementary rules. ClearURLs provides an important public rules foundation for identifying known URL tracking parameters.
