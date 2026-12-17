const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(`${__dirname}/parser.js`, 'utf8');
const videoId = 'abcdefghijk';

function watch(region = 'CN', extra = {}) {
    return `<script>ytcfg.set({"INNERTUBE_CONTEXT_GL":"${region}"});</script><script>var ytInitialPlayerResponse = ${JSON.stringify({
        playabilityStatus: { status: 'OK' }, videoDetails: { videoId, title: 'A } quote " and { nesting' }, ...extra,
    })};</script>`;
}

function harness(args, body) {
    const requests = [], cache = new Map();
    const context = {
        require,
        $arguments: args,
        ProxyUtils: { produce: nodes => nodes.map(node => ({ ...node })) },
        scriptResourceCache: { get: k => cache.get(k), set: (k, v) => cache.set(k, v) },
        $substore: {
            info() {}, error() {}, wait: async () => {},
            http: {
                get: async o => { requests.push(o); return { status: 200, body }; },
                post: async o => ({ body: o.url.endsWith('/start') ? '{"pid":1,"ports":[10001]}' : '{}' }),
            },
        },
    };
    vm.createContext(context);
    vm.runInContext(source, context);
    return { context, requests };
}

test('requires the requested playable watch response and explicit unique region', () => {
    const { context: c } = harness({}, '');
    const classify = body => c.parseYoutubeAdsWatch(body, videoId, new Set(['CN', 'AQ']));
    assert.equal(classify(watch()).status, 'candidate');
    assert.equal(classify(watch('AQ')).status, 'candidate');
    assert.equal(classify(watch('HK') + ' www.google.cn').status, 'not_candidate');
    assert.equal(classify(watch('CN') + '<script>ytcfg.set({"INNERTUBE_CONTEXT_GL":"US"});</script>').status, 'unknown');
    assert.equal(classify(watch('CN', { videoDetails: { videoId: 'wrong' } })).status, 'unknown');
    assert.equal(classify(watch('CN', { playabilityStatus: { status: 'LOGIN_REQUIRED' } })).status, 'unknown');
    assert.equal(classify('www.google.cn ad-free').status, 'unknown');
});

test('ad payload wins over a region candidate; empty arrays are not ad evidence', () => {
    const { context: c } = harness({}, '');
    const classify = extra => c.parseYoutubeAdsWatch(watch('CN', extra), videoId, new Set(['CN']));
    assert.equal(classify({ adPlacements: [{}] }).status, 'ad_signal');
    assert.equal(classify({ adSlots: [{}] }).status, 'ad_signal');
    assert.equal(classify({ playerAds: [{}] }).status, 'ad_signal');
    assert.equal(classify({ adSlots: [] }).status, 'candidate');
    assert.equal(classify({ adSlots: 'unexpected' }).status, 'unknown');
});

test('opt-in watch request is scoped, cached, and never sets the existing star', async () => {
    const input = [
        { name: 'HK 01', type: 'ss', server: 'example.com', port: 443 },
        { name: 'JP 01', type: 'ss', server: 'example.com', port: 444 },
    ];
    const off = harness({ f: '{region}{youtube_ads_status}' }, watch());
    await off.context.operator(input.map(node => ({ ...node })));
    assert.equal(off.requests.length, 0);

    const h = harness({ f: '{region}{youtube_ads_status}', detect: 'youtube_ads',
        options: { youtube_ads: { video_id: videoId, scope: '^HK' } } }, watch());
    const result = await h.context.operator(input.map(node => ({ ...node })));
    assert.equal(result[0].name, 'HK-candidate');
    assert.equal(result[0]._googleCheck, undefined);
    assert.equal(result[1]._capabilityCheck, undefined);
    assert.equal(h.requests[0].url, `https://www.youtube.com/watch?v=${videoId}`);
    assert.equal(h.requests[0].proxy, 'http://127.0.0.1:10001');
    assert.equal(h.requests[0].retries, 0);
    await h.context.operator(input.map(node => ({ ...node })));
    assert.equal(h.requests.length, 1);
});

test('invalid video ID fails before making requests', async () => {
    const h = harness({ detect: 'youtube_ads', options: { youtube_ads: { video_id: 'abc&x=1' } } }, '');
    await assert.rejects(h.context.operator([]), /options\.youtube_ads\.video_id/);
    assert.equal(h.requests.length, 0);
});
