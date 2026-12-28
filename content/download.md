---
title: "Download Infobreaker and URLStrip - Tacita Labs"
description: "Download Tacita Labs apps: Infobreaker (public beta) for macOS and Windows, and URLStrip for iOS/iPadOS, macOS, and Windows. Direct links with published SHA-256 hashes."
url: "/download.html"
---

# Downloads

{{< button href="#urlstrip-desktop" style="secondary" >}}URLStrip for desktop{{< /button >}}
{{< button href="#urlstrip-ios" style="secondary" >}}URLStrip for iOS and iPadOS{{< /button >}}
{{< button href="#infobreaker" style="secondary" >}}Infobreaker beta{{< /button >}}

Both Tacita Labs apps are downloaded directly — no account, no signup.
Desktop releases are published with direct links and published SHA-256
hashes so you can verify the integrity of what you've downloaded.

## Infobreaker - public beta {#infobreaker}

Infobreaker is a [local-first data broker removal tool](/infobreaker.html),
available in public beta for macOS (Intel and Apple Silicon) and Windows
(x64). Install Google Chrome before your first scan — broker automation uses
a real, visible browser with its own separate profile. It is beta software:
expect broker-side changes, human-assist steps, and removals that take weeks
to verify. Free to use for non-commercial use.

{{< infobreaker-downloads >}}

Install notes and a full app walkthrough are in the
[Infobreaker beta guide](/infobreaker-beta-testers.html). Questions and
reports: [infobreaker@tacitalabs.com](mailto:infobreaker@tacitalabs.com).

---

## URLStrip for iOS and iPadOS {#urlstrip-ios}

{{% card %}}
Get the public URLStrip release from the App Store. TestFlight stays
open for beta testers who want the newest builds before they reach the
public release.

[Download URLStrip on the App Store](https://apps.apple.com/us/app/urlstrip/id6763483845)

[Join the URLStrip TestFlight beta](https://testflight.apple.com/join/REgaBTbe)

{{% /card %}}

## URLStrip desktop downloads {#urlstrip-desktop}

{{< button href="/urlstrip/releases/1.5.6-build36/URLStrip-1.5.6-Build36-macOS-universal.dmg" >}}Download URLStrip for macOS{{< /button >}}
{{< button href="/urlstrip/releases/1.5.6-build36/URLStrip-1.5.6-Build36-windows-x64-setup.exe" >}}Download URLStrip for Windows{{< /button >}}

**URLStrip 1.5.6 Build 36** is free for macOS (Apple Silicon and Intel) and Windows (x64).

Known X post share codes and escaped campaign names are cleaned offline.
Aggressive X post cleaning is off by default. Turning it on may remove useful
parameters from supported x.com posts, but keeps recognized language, playback
and accessibility controls.

Cleaning stays local by default. In **Optional Network Actions**, choose
whether to resolve supported Instagram, Threads and Amazon links automatically.
Reddit, eBay and TikTok have separate switches, all off by default. You can also
resolve a single link. The matching service sees your IP address and share URL
and may count a visit.

{{% card %}}

### macOS - Universal (Apple Silicon + Intel)

Native macOS desktop build for Apple Silicon and Intel Macs. Includes URL
cleaning, local Command Guard warnings for risky terminal commands copied to
the clipboard, and an optional command-line tool.

SHA-256: `ccc934cbfd95298e193aa77c14b8d5384810fe5941b8b81f4bd14303a8f59868`

Verify: `shasum -a 256 URLStrip-1.5.6-Build36-macOS-universal.dmg`

Developer ID signed, Apple notarized, and stapled. Includes an optional macOS
command-line tool. Install it from **Advanced Settings** in the app, then run
`urlstrip --help`. [Read the Build 36 release notes](/urlstrip/releases/1.5.6.html).

{{% /card %}}
{{% card %}}

### Windows - x64

Windows desktop release with the same local-cleaning model.

SHA-256: `c3afe863dc243a11545e866e7924c26c1dd034f857545dfff9a3a65859924a1a`

Verify: `certutil -hashfile URLStrip-1.5.6-Build36-windows-x64-setup.exe sha256`

Command Guard watches copied shell, PowerShell, and command-line snippets for
risky patterns such as remote download-and-execute chains, encoded payloads,
and persistence commands. Warnings stay local and the optional neutralize
setting is off by default.

#### Windows publisher verification

URLStrip for Windows is signed with Azure Trusted Signing, so the installer includes a verifiable publisher signature and timestamp. Windows Defender SmartScreen can still show reputation warnings for very new or low-volume releases.

What we publish for every Windows release:

- A signed Windows installer
- A stable GitHub-hosted release artifact
- A public SHA-256 checksum
- A matching version and build number
- A local-first app that cleans URLs on your device

Before installing, you can verify the downloaded installer signature in file properties and compare the installer hash to the SHA-256 value on this page.
{{% /card %}}

---

Want more detail on what the new Monetization Impact and Confidence
labels mean? Read [how URLStrip classifies
tracking](/tracking-methodology.html).

Want to try URLStrip before installing? Use the [browser-based URL cleaner](/clean-url.html). Your pasted URL is processed locally and is not sent to Tacita Labs.

Beta testing URLStrip? See the [tester guide](/beta-testing.html) for
what to try and what to report.

Checksums: [URLStrip 1.5.6 Build 36 SHA256SUMS](/urlstrip/releases/1.5.6-build36/SHA256SUMS)
