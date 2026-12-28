/*
  URLStrip browser cleaner.

  Runs entirely client-side. It loads the public URLStrip rule bundle and
  applies ClearURLs-compatible rules in the browser. Do not add network calls
  that include a pasted URL or cleaned URL.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.URLStripWeb = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_REDIRECT_DEPTH = 5;
  const MAX_INPUT_LENGTH = 16 * 1024;
  const REDDIT_HOSTS = new Set(['reddit.com', 'www.reddit.com', 'old.reddit.com', 'new.reddit.com', 'm.reddit.com', 'np.reddit.com']);

  const CATEGORIES = {
    analytics: 'Analytics',
    socialMedia: 'Social Media',
    advertising: 'Advertising',
    referralMarketing: 'Referral Marketing',
    redirectUnwrapping: 'Redirect Unwrapping',
    ecommerce: 'E-commerce',
    emailMarketing: 'Email Marketing',
  };

  const FALLBACK_PARAMS = [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
    'utm_id', 'utm_source_platform', 'utm_creative_format', 'utm_marketing_tactic',
    'fbclid', 'gclid', 'gclsrc', 'msclkid', 'ttclid', 'twclid',
    'mc_cid', 'mc_eid', '_hsenc', '_hsmi',
    'yclid', 'igshid', 'si', 'feature', 'pp',
  ];

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function safeDecode(value) {
    try {
      return decodeURIComponent(value);
    } catch (_) {
      return value;
    }
  }

  function decodeQueryComponent(value) {
    try {
      return decodeURIComponent(value.replace(/\+/g, ' '));
    } catch (_) {
      return value;
    }
  }

  function rawQueryEntries(url) {
    if (!url.search || url.search.length <= 1) return [];
    return url.search.slice(1).split('&').map((rawToken) => {
      const separator = rawToken.indexOf('=');
      const rawName = separator >= 0 ? rawToken.slice(0, separator) : rawToken;
      const rawValue = separator >= 0 ? rawToken.slice(separator + 1) : '';
      return [decodeQueryComponent(rawName), decodeQueryComponent(rawValue), rawToken];
    });
  }

  function compile(pattern, flags = 'i') {
    try {
      return new RegExp(pattern, flags);
    } catch (_) {
      return null;
    }
  }

  function categorizeProvider(name, provider) {
    const lower = String(name || '').toLowerCase();

    if ((provider.redirections || []).length > 0) return CATEGORIES.redirectUnwrapping;
    if (/(amazon|aliexpress|ebay|shopify|etsy|walmart)/.test(lower)) return CATEGORIES.ecommerce;
    if (/(facebook|twitter|instagram|tiktok|linkedin|reddit|youtube|snapchat|pinterest)/.test(lower)) return CATEGORIES.socialMedia;
    if (/(google ad|doubleclick|bing|adform|adservice|criteo)/.test(lower)) return CATEGORIES.advertising;
    if (/(google|analytics|adobe|yandex|matomo|piwik|segment|hotjar|mixpanel)/.test(lower)) return CATEGORIES.analytics;
    if (/(mailchimp|hubspot|sendgrid|constantcontact|campaign)/.test(lower)) return CATEGORIES.emailMarketing;
    if ((provider.referralMarketing || []).length > 0) return CATEGORIES.referralMarketing;

    return CATEGORIES.analytics;
  }

  function categorizeFallbackParam(param) {
    if (param.startsWith('utm_')) return CATEGORIES.analytics;
    if (['fbclid', 'twclid', 'igshid', 'ttclid'].includes(param)) return CATEGORIES.socialMedia;
    if (['gclid', 'gclsrc', 'msclkid'].includes(param)) return CATEGORIES.advertising;
    if (['mc_cid', 'mc_eid', '_hsenc', '_hsmi'].includes(param)) return CATEGORIES.emailMarketing;
    return CATEGORIES.analytics;
  }

  function normalizeProvider(provider) {
    return {
      urlPattern: provider.urlPattern || '',
      completeProvider: Boolean(provider.completeProvider),
      rules: Array.isArray(provider.rules) ? provider.rules : [],
      rawRules: Array.isArray(provider.rawRules) ? provider.rawRules : [],
      referralMarketing: Array.isArray(provider.referralMarketing) ? provider.referralMarketing : [],
      exceptions: Array.isArray(provider.exceptions) ? provider.exceptions : [],
      redirections: Array.isArray(provider.redirections) ? provider.redirections : [],
      forceRedirection: Boolean(provider.forceRedirection),
    };
  }

  function compileProvider(name, rawProvider) {
    const provider = normalizeProvider(rawProvider || {});
    const urlRegex = compile(provider.urlPattern, 'i');
    if (!urlRegex) return null;

    const category = categorizeProvider(name, provider);
    const compiled = {
      name,
      provider,
      category,
      urlRegex,
      exceptionRegexes: provider.exceptions.map((p) => compile(p, 'i')).filter(Boolean),
      paramRegexes: provider.rules.map((p) => ({ regex: compile(`^${p}$`, 'i'), pattern: p })).filter((r) => r.regex),
      referralParamRegexes: provider.referralMarketing.map((p) => ({ regex: compile(`^${p}$`, 'i'), pattern: p })).filter((r) => r.regex),
      rawRuleRegexes: provider.rawRules.map((p) => ({ regex: compile(p, 'gi'), pattern: p })).filter((r) => r.regex),
      redirectionRegexes: provider.redirections.map((p) => ({ regex: compile(p, 'i'), pattern: p })).filter((r) => r.regex),
    };
    return compiled;
  }

  function createEngine(clearURLsData, supplementaryData) {
    const providers = [];
    const skippedProviders = [];

    function append(file) {
      if (!file || !file.providers) return;
      for (const [name, provider] of Object.entries(file.providers)) {
        const compiled = compileProvider(name, provider);
        if (compiled) providers.push(compiled);
        else skippedProviders.push(name);
      }
    }

    append(clearURLsData);
    append(supplementaryData);

    const fallbackRules = [];
    fallbackRules.push({ regex: /^utm_.*$/i, ruleID: `${CATEGORIES.analytics}:utm_*`, category: CATEGORIES.analytics });
    for (const param of FALLBACK_PARAMS) {
      if (param.startsWith('utm_')) continue;
      const category = categorizeFallbackParam(param);
      fallbackRules.push({ regex: new RegExp(`^${escapeRegExp(param)}$`, 'i'), ruleID: `${category}:${param}`, category });
    }

    return { providers, fallbackRules, skippedProviders };
  }

  function isException(urlString, provider) {
    return provider.exceptionRegexes.some((regex) => regex.test(urlString));
  }

  function matchingProviders(engine, urlString) {
    return engine.providers.filter((provider) => provider.urlRegex.test(urlString));
  }

  function extractRedirection(urlString, provider) {
    for (const { regex, pattern } of provider.redirectionRegexes) {
      regex.lastIndex = 0;
      const match = regex.exec(urlString);
      if (match && match[1]) {
        return { destination: safeDecode(match[1]), pattern };
      }
    }
    return null;
  }

  function applyRawRules(urlString, provider) {
    let result = urlString;
    const applied = [];
    for (const { regex, pattern } of provider.rawRuleRegexes) {
      regex.lastIndex = 0;
      const before = result;
      result = result.replace(regex, '');
      if (result !== before) applied.push(pattern);
    }
    return { result, applied };
  }

  function shouldStripParam(name, provider) {
    for (const { regex, pattern } of provider.paramRegexes) {
      regex.lastIndex = 0;
      if (regex.test(name)) return { ruleID: `${provider.category}:${pattern}`, category: provider.category };
    }
    for (const { regex, pattern } of provider.referralParamRegexes) {
      regex.lastIndex = 0;
      if (regex.test(name)) return { ruleID: `${CATEGORIES.referralMarketing}:${pattern}`, category: CATEGORIES.referralMarketing };
    }
    return null;
  }

  function shouldStripFallback(engine, name) {
    for (const rule of engine.fallbackRules) {
      rule.regex.lastIndex = 0;
      if (rule.regex.test(name)) return { ruleID: rule.ruleID, category: rule.category };
    }
    return null;
  }

  function isRedditHost(host) {
    const lower = String(host || '').toLowerCase();
    return lower === 'reddit.com' || lower.endsWith('.reddit.com');
  }

  function redditJSChallengeParamsToStrip(url, queryEntries) {
    if (!isRedditHost(url.hostname)) return new Set();
    const names = new Set(queryEntries.map(([name]) => name));
    const hasChallengeFlag = queryEntries.some(([name, value]) => name === 'js_challenge' && value === '1');
    const hasSolutionAndToken = names.has('solution') && names.has('token');
    const hasChallengeRedirectState = names.has('jsc_orig_r');
    if (!hasChallengeFlag && !hasSolutionAndToken && !hasChallengeRedirectState) return new Set();
    return new Set(['solution', 'js_challenge', 'token', 'jsc_orig_r']);
  }

  function isGoogleSearchUrl(url) {
    const host = url.hostname.toLowerCase();
    return (host === 'google.com' || host.endsWith('.google.com'))
      && url.pathname === '/search'
      && url.searchParams.has('q');
  }

  function googleSearchParamsToStrip(url) {
    return isGoogleSearchUrl(url) ? new Set(['client']) : new Set();
  }

  function hasGoogleLocalResultFragment(url) {
    if (!isGoogleSearchUrl(url) || !url.hash) return false;
    const fragment = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
    return ['lkt=', 'lpg=', 'trex=', 'rc_ludocids:', 'trex_id:'].some((marker) => fragment.includes(marker));
  }

  function parseInput(input) {
    const trimmed = String(input || '').trim();
    if (!trimmed) return { error: 'empty', trimmed };
    if (trimmed.length > MAX_INPUT_LENGTH) return { error: 'too_long', trimmed };
    let url;
    try {
      url = new URL(trimmed);
    } catch (_) {
      return { error: 'invalid', trimmed };
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return { error: 'unsupported_scheme', trimmed };
    return { url, trimmed };
  }

  function normalizedFrontendBaseUrl(value, fallback) {
    const trimmed = String(value || '').trim();
    let candidate = trimmed;
    if (!candidate && fallback) candidate = fallback;
    if (!candidate) return null;
    if (!candidate.includes('://')) candidate = `https://${candidate}`;

    let frontend;
    try {
      frontend = new URL(candidate);
    } catch (_) {
      return fallback && fallback !== value ? normalizedFrontendBaseUrl(fallback, null) : null;
    }

    if (!['http:', 'https:'].includes(frontend.protocol) || frontend.username || frontend.password || frontend.search || frontend.hash) {
      return fallback && fallback !== value ? normalizedFrontendBaseUrl(fallback, null) : null;
    }

    frontend.pathname = '';
    frontend.search = '';
    frontend.hash = '';
    const normalized = frontend.toString();
    return normalized.endsWith('/') ? normalized.slice(0, -1) : normalized;
  }

  function applyPrivacyRedirect() {
    return null; // Ignore all saved third-party viewer preferences.
  }

  function isEncryptedRedirect(input) {
    const prefix = 'https://search.brave.com/go/v1#';
    return input.startsWith(prefix) && input.length > prefix.length;
  }

  const xAliases = new Set('2A 2N 5F 9W AN Dk EC I9 Ki LW M5 Ob Ow P7 R5 RO SJ WB wN Yg'.split(' '));
  const reserved = new Set('i home explore search notifications messages settings compose intent share login logout signup account accounts oauth auth api help about privacy tos jobs download hashtag topics lists communities premium bookmarks connect connect_people following followers status statuses widgets ads business support admin user users twitter x'.split(' '));
  const controls = new Set('lang language locale t time start end autoplay muted mute loop cc captions subtitles accessibility alt'.split(' '));
  const protectedKeys = new Set('sig signature hmac x-amz-signature x-goog-signature oauth_signature signed sign policy key-pair-id x-amz-credential x-goog-credential token access_token id_token auth authorization oauth_token code state jwt api_key key session session_id auth_token'.split(' '));

  function xPost(raw) {
    const match = /^https:\/\/[xX]\.[cC][oO][mM]\/([A-Za-z0-9_]{1,15})\/status\/[1-9][0-9]{0,19}(?:\/(?:photo|video)\/[1-4])?\/?\?/.exec(raw);
    if (!match || reserved.has(match[1].toLowerCase()) || /[^\x21-\x7e]/.test(raw)) return false;
    try { decodeURIComponent(raw); return true; } catch (_) { return false; }
  }

  function ruleName(name) {
    return /^utm\\_(?:source|medium|campaign|term|content|id|source_platform|creative_format|marketing_tactic)$/i.test(name)
      ? name.toLowerCase().replace('\\', '') : name;
  }

  function performClean(engine, trimmed, depth, options = {}) {
    if (isEncryptedRedirect(trimmed)) return null;
    let currentURL = trimmed;
    const matchedRuleIDs = [];
    const matchedCategories = new Set();
    const matching = matchingProviders(engine, currentURL);
    let redirectUnwrapped = false;

    for (const provider of matching) {
      if (isException(currentURL, provider)) continue;
      const redirect = extractRedirection(currentURL, provider);
      if (redirect) {
        redirectUnwrapped = true;
        matchedCategories.add(CATEGORIES.redirectUnwrapping);
        matchedRuleIDs.push(`${CATEGORIES.redirectUnwrapping}:${redirect.pattern}`);

        if (depth < MAX_REDIRECT_DEPTH) {
          const inner = performClean(engine, redirect.destination, depth + 1, options);
          if (inner && inner.status === 'cleaned') {
            return {
              ...inner,
              originalUrl: trimmed,
              paramsRemoved: inner.paramsRemoved + 1,
              matchedRuleIds: matchedRuleIDs.concat(inner.matchedRuleIds),
              matchedCategories: Array.from(new Set([...matchedCategories, ...inner.matchedCategories])),
              redirectUnwrapped: true,
            };
          }
        }

        return {
          status: 'cleaned',
          originalUrl: trimmed,
          cleanedUrl: redirect.destination,
          paramsRemoved: 1,
          removedQueryParameters: [],
          matchedRuleIds: matchedRuleIDs,
          matchedCategories: Array.from(matchedCategories),
          redirectUnwrapped,
        };
      }
    }

    for (const provider of matching) {
      if (isException(currentURL, provider)) continue;
      const { result, applied } = applyRawRules(currentURL, provider);
      if (result !== currentURL) {
        currentURL = result;
        matchedCategories.add(provider.category);
        for (const pattern of applied) matchedRuleIDs.push(`${provider.category}:${pattern}`);
      }
    }

    let url;
    try {
      url = new URL(currentURL);
    } catch (_) {
      return null;
    }

    const post = currentURL === trimmed && xPost(currentURL);
    const wire = currentURL.split('#', 1)[0];
    const query = wire.indexOf('?');
    const entries = rawQueryEntries(post ? { search: wire.slice(query) } : url);
    const escaped = entries.some(([key]) => ruleName(key) !== key);
    if ((post || escaped) && entries.some(([key]) => protectedKeys.has(key.toLowerCase()))) return null;
    let policyRemoved = 0;
    const redditChallengeParams = redditJSChallengeParamsToStrip(url, entries);
    const googleSearchParams = googleSearchParamsToStrip(url);
    const filtered = [];
    const removedQueryParameters = [];

    for (const [name, value, rawToken] of entries) {
      const key = ruleName(name);
      const lower = name.toLowerCase();
      if (post && controls.has(lower) && (lower !== 't' || /^[0-9]+$/.test(value))) {
        filtered.push(rawToken);
        continue;
      }
      let strip = null;

      if (post && xAliases.has(name) && /^[A-Za-z0-9]{2}=[A-Za-z0-9_-]{19}$/.test(rawToken)) {
        strip = { ruleID: 'socialMedia:x_share:' + name, category: CATEGORIES.socialMedia };
      }

      if (redditChallengeParams.has(name)) {
        strip = { ruleID: `${CATEGORIES.socialMedia}:reddit_js_challenge:${name}`, category: CATEGORIES.socialMedia };
      }

      if (!strip && googleSearchParams.has(name)) {
        strip = { ruleID: `${CATEGORIES.analytics}:google_search:${name}`, category: CATEGORIES.analytics };
      }

      if (!strip) {
        for (const provider of matching) {
          if (isException(currentURL, provider)) continue;
          strip = shouldStripParam(key, provider);
          if (strip) break;
        }
      }

      if (!strip) strip = shouldStripFallback(engine, key);
      if (!strip && post && options.aggressiveXPosts === true && rawToken) {
        policyRemoved++;
        removedQueryParameters.push(name);
        continue;
      }

      if (strip) {
        matchedRuleIDs.push(strip.ruleID);
        matchedCategories.add(strip.category);
        removedQueryParameters.push(name);
      } else {
        filtered.push(rawToken);
      }
    }

    if (entries.length > 0) {
      url.search = filtered.length > 0 ? filtered.join('&') : '';
    }

    const googleLocalFragmentRemoved = hasGoogleLocalResultFragment(url);
    if (googleLocalFragmentRemoved) {
      url.hash = '';
      matchedRuleIDs.push(`${CATEGORIES.analytics}:google_search:local_fragment`);
      matchedCategories.add(CATEGORIES.analytics);
    }

    // Parsing alone is not a cleaning action: serialization can erase empty
    // userinfo, explicit default ports, or other untouched URL spelling.
    const cleanedString = (post || escaped) && removedQueryParameters.length && !googleLocalFragmentRemoved
      ? wire.slice(0, query) + (filtered.length ? '?' + filtered.join('&') : '') + currentURL.slice(wire.length)
      : removedQueryParameters.length > 0 || googleLocalFragmentRemoved
      ? url.toString() : currentURL;
    const privacyRedirect = null; // Third-party privacy viewers are retired.
    const finalString = privacyRedirect ? privacyRedirect.redirectedUrl : cleanedString;
    const rawRulesApplied = currentURL !== trimmed && removedQueryParameters.length === 0 ? 1 : 0;
    const fragmentRulesApplied = googleLocalFragmentRemoved ? 1 : 0;
    if (finalString === trimmed) return null;

    return {
      status: 'cleaned',
      originalUrl: trimmed,
      cleanedUrl: finalString,
      ...(policyRemoved ? { policyRemoved } : {}),
      paramsRemoved: removedQueryParameters.length + rawRulesApplied + fragmentRulesApplied,
      removedQueryParameters,
      matchedRuleIds: matchedRuleIDs,
      matchedCategories: Array.from(matchedCategories),
      redirectUnwrapped,
      privacyRedirect: privacyRedirect ? privacyRedirect.info : null,
    };
  }

  function isUnresolvedRedditShare(value) {
      if (!value || /[\s\\]/.test(value)) return false;
      const match = value.match(/^https:\/\/(?:www\.)?reddit\.com(\/[^?#]*)(?:[?#].*)?$/i);
      return Boolean(match && /^\/(?:r\/[A-Za-z0-9_]{1,32}\/)?s\/[A-Za-z0-9_-]{1,64}\/?$/.test(match[1]));
  }

  function cleanUrl(engine, input, options = {}) {
    if (!engine || !Array.isArray(engine.providers)) throw new Error('URLStrip rules engine is not loaded');
    const parsed = parseInput(input);
    if (parsed.error) return { status: 'invalid', input: parsed.trimmed, reason: parsed.error };

    if (isEncryptedRedirect(parsed.trimmed)) {
      return { status: 'unchanged', originalUrl: parsed.trimmed,
        classification: 'encrypted_redirect', message: 'Open this result, then clean the destination URL.' };
    }
    const result = performClean(engine, parsed.trimmed, 0, options);
    if (isUnresolvedRedditShare(result?.cleanedUrl || parsed.trimmed)) {
      return { originalUrl: parsed.trimmed, cleanedUrl: parsed.trimmed, removedQueryParameters: [],
        ...result, status: 'unresolved', classification: 'reddit_share',
        message: 'Unresolved Reddit share link. The destination is hidden. Open the link yourself, then clean the destination URL.' };
    }
    if (!result) return { status: 'unchanged', originalUrl: parsed.trimmed };
    return result;
  }

  async function loadEngine(options = {}) {
    const manifestUrl = options.manifestUrl || '/urlstrip/rules/v2/stable/manifest.json';
    const fetchImpl = options.fetch || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
    if (!fetchImpl) throw new Error('fetch is not available');

    const manifest = await fetchImpl(manifestUrl).then((r) => {
      if (!r.ok) throw new Error(`Could not load URLStrip rules manifest: ${r.status}`);
      return r.json();
    });

    if (manifest.schemaVersion !== 2 || manifest.channel !== 'stable') throw new Error('Expected v2 Stable rules');
    const base = new URL(manifestUrl, typeof location !== 'undefined' ? location.href : 'https://www.tacitalabs.com/');
    const version = manifest.currentVersion;
    const clearFile = (manifest.files || []).find((file) => file.kind === 'clearurls');
    const supplementaryFile = (manifest.files || []).find((file) => file.kind === 'urlstrip-supplementary');

    function fileUrl(file) {
      if (!file) return null;
      // Prefer same-origin relative rule files so local previews and Pages deploys
      // both load the rules from the site being viewed. The manifest keeps
      // absolute production URLs for app update clients, but the web tool should
      // not reach across origins during preview.
      if (file.path && version) return new URL(`${version}/${file.path}`, base).toString();
      if (file.url) return file.url;
      return null;
    }

    const clearUrl = fileUrl(clearFile) || new URL(`${version}/data.min.json`, base).toString();
    const supplementaryUrl = fileUrl(supplementaryFile) || new URL(`${version}/urlstrip-supplementary.json`, base).toString();

    async function verifiedRules(url, file) {
      if (!file || !/^[a-f0-9]{64}$/.test(file.sha256)) throw new Error('Missing rule file hash');
      const response = await fetchImpl(url);
      if (!response.ok) throw new Error(`Could not load URLStrip rules: ${response.status}`);
      const bytes = await response.arrayBuffer();
      const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
      if (hash !== file.sha256 || bytes.byteLength !== file.bytes) throw new Error('Rule file integrity check failed');
      return JSON.parse(new TextDecoder().decode(bytes));
    }
    const [clearURLsData, supplementaryData] = await Promise.all([
      verifiedRules(clearUrl, clearFile), verifiedRules(supplementaryUrl, supplementaryFile),
    ]);

    function supportedProviders(doc) {
      if (!Array.isArray(doc.rules)) throw new Error('Unsupported v2 rule document');
      return { providers: Object.fromEntries(doc.rules.map(rule => {
        const supported = ['provider.regex.v1', 'query.raw.v1', 'authority.strict.v1'];
        if (rule.type !== 'provider' || !Array.isArray(rule.requires) ||
            rule.requires.some(capability => !supported.includes(capability)) ||
            !Array.isArray(rule.dependsOn) || rule.dependsOn.length) {
          throw new Error('Unsupported rule capability');
        }
        return [rule.id, { ...rule.match, ...rule.action }];
      })) };
    }
    const engine = createEngine(supportedProviders(clearURLsData), supportedProviders(supplementaryData));
    if (!engine.providers.length || engine.skippedProviders.length) throw new Error('Unsupported rule provider');
    engine.manifest = manifest;
    engine.ruleUrls = { clearUrl, supplementaryUrl };
    return engine;
  }

  return {
    CATEGORIES,
    FALLBACK_PARAMS,
    MAX_INPUT_LENGTH,
    createEngine,
    loadEngine,
    cleanUrl,
    _private: { parseInput, categorizeProvider, redditJSChallengeParamsToStrip, applyPrivacyRedirect },
  };
});
