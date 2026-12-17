# Sub-Store 节点格式化脚本

## enhancer.js

独立的节点连接参数覆盖操作器。将 `/api/module/enhancer.js` 作为脚本链接加入订阅；默认不改任何字段。它不会关闭证书验证，也不会为缺少 `network` 的节点添加默认传输方式。

| 参数 | 说明 |
| --- | --- |
| `scope` / `exclude` | 按原始节点名匹配 / 排除的正则，忽略大小写 |
| `type` | 协议白名单，逗号分隔，如 `vmess,vless` |
| `host` | 修改受支持传输的 Host 或混淆 Host |
| `sni` | 修改受支持 TLS 节点的 SNI；与 `host` 独立 |
| `path` / `method` | 修改受支持传输的路径 / HTTP 方法 |
| `download_host` / `download_sni` / `download_path` | 分别修改已有 VLESS XHTTP 下载连接的 Host、SNI、路径，不影响主连接 |
| `port` | 目标端口，范围 1–65535 |
| `prefix` / `suffix` | 只为实际修改了连接参数的节点添加前缀 / 后缀 |

支持 VMess/VLESS 的 WS、H2、HTTP 及 VLESS XHTTP，以及 Trojan WS、Snell 混淆 Host、SS 插件 Host、Shadow TLS 和 AnyTLS SNI；协议不适用的字段会跳过。XHTTP 下载参数仅作用于已有 `download-settings`，不会自动创建。端口覆盖适用于匹配的节点。参数必须与服务端配置一致，否则节点可能不可用；请先使用预览核对。脚本不会修改 `skip-cert-verify`。

示例：`scope=HK&type=vmess,vless&host=example.com&sni=tls.example.com&path=/ws&port=443`。

## parser.js

HTTP META 探测 + 重命名 + 排序 + 限流，一次完成。

> 完整参数说明见脚本头部的 JSDoc

### 快速开始

**mode: link**（推荐）：

```
https://fastly.jsdelivr.net/gh/rz467fzs7d/openwrt-network-stack@db19ed6/sub-store/scripts/parser.js#f={region}{i:2d}{tag}&c=-&s={region}ASC
```

参数命名规则：按功能分组加前缀（`meta_*` HTTP META 服务、`probe_*` 探测流程、`cache*` 缓存），常用的 `format`/`connector`/`sort`/`debug`/`env` 保留短别名。

常用参数：

| 参数 | 缩写 | 说明 | 默认值 |
|------|------|------|--------|
| `format` | `f` | 格式化模板 | `{region_code}` |
| `connector` | `c` | 占位符连接符 | `-` |
| `sort` | `s` | 排序规则 | 无 |
| `debug` | `d` | 调试日志 | `true` |
| `env` | `e` | 环境变量式注入，格式 `{IPINFO_API_TOKEN:xxx}` | 无 |
| `cache` | - | 使用 Sub-Store 脚本缓存 | `true` |
| `cache_fallback` | - | 探测失败时用节点身份兜底缓存 | `true` |
| `probe_all` | - | 强制对所有节点探测（默认名称可识别 region 时跳过） | `false` |
| `probe_lookup` | - | 落地信息查询方式：`api` 或 `mmdb` | `api` |
| `probe_concurrency` | - | 探测并发数 | `10` |
| `probe_retries` | - | 请求重试次数 | `1` |
| `probe_retry_delay` | - | 请求重试间隔(ms) | `1000` |

更多参数（`meta_host`/`meta_port`/`probe_api`/`ipinfo_url`/`ipinfo_token`/`flat`/`debug_node` 等）见脚本头部的 JSDoc。

`probe_lookup=mmdb` 时，通过节点请求出口 IP（默认 `https://api64.ipify.org`），再用 Sub-Store 的 `ProxyUtils.MMDB` 查询国家和 ASN 组织；可用 `mmdb_country_path` / `mmdb_asn_path` 指定数据库路径，否则使用 Sub-Store 环境配置。默认仍按名称识别跳过探测；需要实测所有节点时设置 `probe_all=true`，并按需设置 `force_geo_region=true` 使用实测地区命名。MMDB 与 API 结果分开缓存，失败不使用入口 IP 或身份兜底缓存冒充落地；不影响其他检测。

### 可选能力检测

UDP、HTTP、GPT、入口、出口、IPv6、测速和 YouTube 广告信号检测默认关闭；使用 `detect=udp,http,exit,gpt,entrance,ipv6,speed,youtube_ads` 按需启用。模板含 `{region*}` 时仍会自动触发出口检测。默认不会删除节点或设置 `_failed`。

`options` 是 JSON 对象，按检测类型设置原始节点名的正则范围及选项，例如：

```json
{"exit":{"scope":"HK|MO|TW"},"udp":{"scope":"HK"},"http":{"scope":"JP","samples":3}}
```

各类型均支持 `scope`、`exclude`、`timeout`；`exit` 还支持 `source`、`concurrency`、`cache_ttl`，`udp` 支持 `ntp`，`http` 支持 `samples`、`url`、`status`，`gpt` 支持 `client`（`ios`、`android` 或 `web`）。`check` 为兼容别名，两者同时设置时以 `detect` 为准，即使 `detect` 为空；都不设置时才使用旧的 `check_udp` / `check_http`。`{region*}` 仍会独立触发出口检测。

`ipv6` 通过节点访问 IPv6 专用服务，成功时 `_capabilityCheck.ipv6` 返回出口 IPv6；失败是 `unknown`，不等于不支持。`speed` 从 Cloudflare 下载测试数据，`options.speed.bytes` 默认 1048576，最多 10485760 字节，单节点依次测速；记录 `_capabilityCheck.speed.mbps`，结果受测试目标和时间影响。测速消耗流量，默认关闭。

`sort=http_latency:asc` 或 `sort=speed:desc` 可按 HTTP 平均耗时、测速结果排序，没有结果的节点始终排在最后。显式配置 `options.http.max_latency`（毫秒）或 `options.http.max_failure_rate`（百分比）才按阈值剔除已有结果的节点；没有结果的节点保留。可通过 `{entrance_region}` / `{entrance_isp}` 和 `{exit_region}` / `{exit_isp}` 组合展示入口与落地；落地字段依赖实际地区探测，需要时设置 `probe_all=true`，不会把节点名称推断当作实测出口。

`dedupe=true` 可按完整连接配置去重，仅保留第一项，默认关闭；密码、SNI 等连接配置不同不会合并。节点名不同但连接配置相同的节点会合并。

`flat=auto` 可按 DNS A 记录自动裂变：保留原始域名节点并附加 IP 节点，默认关闭；使用 Sub-Store 的 DoH 接口，默认 `https://dns.alidns.com/dns-query`，可用 `flat_dns` 修改，`flat_dns_timeout` 默认为 5000 毫秒。每个域名最多 16 个公网地址，解析失败、内网/Fake IP 或不支持的协议与传输不生成派生节点。保留既有 SNI 和 WebSocket Host；必要时使用原域名补齐。使用插件或非 TCP/WS 传输的节点保留原样。派生节点不继承入口、服务检测结果，是否可连接仍应单独测试。现有静态 `flat={域名:IP,IP}` 用法不变。

`gpt` 仅探测对应客户端入口，返回 `_capabilityCheck.gpt`：`reachable` 表示收到可识别的入口响应（网页端为可识别的 ChatGPT 页面），`unsupported` 表示地区不支持，其他结果为 `unknown`，不保证登录或对话成功。`entrance` 解析服务器域名后查询公开 IP 的国家和运营商，结果写入 `_entrance`，不更改服务器地址；会将公网入口 IP 发送给 ip-api.com，内网地址不查询。DNS 和数据库结果可能与客户端实际连接路径不同。

HTTP 成功样本的平均耗时记录在 `_capabilityCheck.http.averageLatencyMs`；`{http_latency}`、`{gpt_status}`、`{entrance_region}`、`{entrance_isp}` 可用于格式模板。未指定 `format` 时，成功的检测结果自动追加到默认名称：UDP 为 `UDP`、GPT 入口为 `GPT`、入口为地区代码、HTTP 为毫秒数，确认送中则在地区后附加 `*`。未知或失败不显示；指定 `format` 后完全由模板控制。

以下旧参数仍可使用：

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `check_udp` | `false` | 经节点通过 HTTP META 测试 NTP UDP |
| `check_http` | `false` | 经节点测试 HTTP 请求 |
| `check_samples` | `1` | HTTP 请求次数，最大 20；多次时计算请求失败率 |
| `check_scope` / `check_exclude` | `.*` / 空 | 检测范围 / 排除规则 |
| `check_timeout` / `check_concurrency` | `5000` / `2` | 单请求毫秒 / 并发节点数 |
| `check_ntp` | `time.apple.com` | NTP 目标 |
| `check_url` / `check_status` | Cloudflare 204 / `204` | HTTP 目标及预期状态码 |
| `check_cache_ttl` | `21600000` | 成功缓存毫秒；不完整结果最多缓存 10 分钟，`cache=false` 关闭 |

结果在 `_capabilityCheck.udp` 与 `_capabilityCheck.http`：UDP 为 `ok` / `unknown`；HTTP 包含状态、成功数、失败数、采样次数及 `failureRate`。该百分比是对指定 URL 的**请求失败率**，不是网络层丢包率。`{udp_status}`、`{http_status}`、`{http_failure_rate}` 可选用于命名；未检测时为空。flat 派生的新地址不继承结果。

例如：`check_udp=true&check_http=true&check_scope=HK&check_samples=3`。结果依赖测试时间、目标及路径；UDP 失败不能证明所有 UDP 不可用。HTTP META UDP 接口参考 [上游脚本](https://github.com/xream/scripts/blob/main/surge/modules/sub-store-scripts/check/http_meta_udp.js)，NTP 参数独立读取 `check_ntp`。

### YouTube 广告信号检测（可选）

设置 `detect=youtube_ads` 和 `options.youtube_ads.video_id`（11 位公开视频 ID），从每个匹配节点请求一次未登录的 YouTube 观看页。不下载视频，也不会播放、跳过或点击广告。建议选已在普通出口上验证会投放广告的公开视频，并用 `scope` / `exclude` 限制探测范围。可设 `timeout`（毫秒）和 `candidate_regions`（默认 `["CN"]`）。其他候选地区由使用者按 [YouTube 投放市场](https://support.google.com/youtube/answer/1342206)维护；不使用 Premium 可用性或节点名称推断。

- `ad_signal`：该视频的播放器响应带有非空广告字段。有广告信号，不代表已播放广告。
- `candidate`：视频返回可播放状态，YouTube 地区命中配置，未发现上述广告信号。不是无广告实测结果。
- `not_candidate`：可播放，但地区不在配置范围内。不能据此断言有广告。
- `unknown`：地区缺失或冲突、无法解析播放器、视频不可播放或请求失败。

结果为 `_capabilityCheck.youtube_ads`，可用 `{youtube_ads_status}` 和 `{youtube_ads_region}` 显式输出。沿用能力检测的缓存与并发设置，不改 `{region*}`、不自动改名或删节点。网页信号不能替代同一客户端的有广告出口对照实播。

对照参考：[RegionRestrictionCheck](https://github.com/lmc999/RegionRestrictionCheck/blob/main/check.sh) 检测 Premium 和地区；[QuietTube](https://github.com/K-Laboratory/QuietTube) 观察播放器广告字段；[YouTube Ad Reloader](https://github.com/antonpictures/youtube-punisher/blob/main/content.js) 观察实际播放器状态。此检测不移植广告拦截或跳过代码。

### Google / YouTube 送中检测（可选）

当重命名模板 `f` / `format` 包含 `{region*}` 或 `detect` 包含 `exit` 时执行检测及读取检测缓存。
仅使用 `{region}`、未设置模板或仅使用 `{exit_is_cn}` 均不触发检测；范围参数仅在启用后生效。

检测方法移植自 RegionRestrictionCheck，来源与许可证见
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。不使用普通 GeoIP 国家推断 Google 地区。

| 参数 | 说明 | 默认值 |
| --- | --- | --- |
| `exit_is_cn_check` | 默认按现有名称地区识别检测亚洲地区（含港澳台）；可覆盖为原始节点名正则，忽略大小写；显式空值关闭，`.*` 全量 | 亚洲 |
| `exit_is_cn_check_exclude` | 排除节点名正则，优先于包含范围 | 空 |
| `exit_is_cn_check_timeout` | 每个请求超时，毫秒 | `5000` |
| `exit_is_cn_check_concurrency` | 同时检测的节点数 | `2` |
| `exit_is_cn_check_cache_ttl` | 每项明确结果独立缓存时长，毫秒；该项未知时最长 10 分钟，META 启动失败最长 1 分钟 | `21600000`（6 小时） |

例如参数：

```text
exit_is_cn_check=JP|日本&exit_is_cn_check_exclude=Office|Local
```

不传 `exit_is_cn_check` 时默认检测亚洲地区（含港澳台、中亚、中东），复用现有名称地区识别（代码、中文名称、旗帜等）。
范围代码见 `GOOGLE_CHECK_ASIA_REGIONS`；不包含俄罗斯、澳大利亚、新西兰、欧洲和美洲地区。
显式传 `exit_is_cn_check=` 关闭；传自定义正则覆盖默认范围，而不是叠加。
匹配对象是进入 parser 的节点名，不是 `{region}` 格式化后的名字。
无匹配时不启动检测。名称已识别国家或已命中 GeoIP 缓存不会跳过该检测。
每个待测节点通过自己的 HTTP META 代理端口访问 Google 条款页面，提取英文地区版本；`China` 标记为 `cn`。
设置 `options={"exit":{"source":"youtube"}}` 可切换至 YouTube Premium；默认值为 `terms`。
Google Play 检测及 `{google_play_region}` 已移除。
不会切换 OpenClash 的在用节点。默认每个待测节点仅增加一次请求。

结果按来源保存在 `_googleCheck.terms` 或 `_googleCheck.youtube`，包含 `status`、`region`、
`reason`；并输出 `[PARSER][GOOGLE]` 日志、缓存来源与检测时间。
条款地区状态为 `cn`、`available` 或 `unknown`；YouTube 还可能是 `unavailable`。
两种来源使用独立缓存，切换来源不会复用旧结果。日志包含来源和待请求数量；`cache=false` 可绕过缓存。

只有名称或内部元数据不同、其余连接配置完全一致的节点，共用检测缓存。同一 Sub-Store 进程内，重叠刷新中连接及检测参数相同的待测节点也共用进行中的请求。协议、凭据、SNI、嵌套选项及数组顺序均参与比较；缓存键只保存连接配置的摘要。输出节点和各自的检测范围不变。升级后旧缓存不复用，由 Sub-Store 按全局缓存时效清理。

YouTube 请求不携带固定 Cookie。地区依次从播放器地区、页面国家码和兼容字段提取。明确的 CN 地区、可见的 `google.cn` 重定向，或 Premium 未确认时出现的上游 CN 页面标记，才判为 `cn`。正常 Premium 页中单独出现 `www.google.cn` 不覆盖地区，Premium 不可用也不等于 CN。HTTP 错误、超时或无有效页面返回未知；不拿条款地区覆盖 YouTube 结果。
条款地区原样返回页面地区文字，不强制换算国家码；两种来源的结果互不混用。

不会改写原来的节点地区、设置 `_failed` 或删除节点。可选模板占位符：
`{youtube_region}`、`{youtube_status}`、`{terms_region}`。
未启用或未命中范围时这些占位符为空；默认模板不变。
缓存按节点配置隔离，不使用地区探测的身份兜底缓存；`cache=false` 也关闭这项缓存。
`flat` 派生的其他服务器地址不继承 Google 检测结果或计算出的星号；模板中的字面量星号保留。

`{region*}` 返回带送中标记的地区字段：选定来源明确返回 `cn` 时输出 `HK*` 等。
结果过期后，如果复测返回 `unknown`，最多额外保留标记 30 分钟，从上次明确结果的过期时间起算；
反复失败不会延长时间，明确的非 CN 结果立即去掉标记。状态占位符仍显示本次结果，日志用 `retainedCn` 区分。
作为一个字段正常参与 connector 拼接，
不改变原始 `region_code` 或地区分组编号。例如：

```text
f={prefix:ENET}{region*}{i:2d}{tag:Home=家宽|home}
```

输出 `ENET-HK*-01` 或 `ENET-HK*-01-Home`；未标记节点仍为 `ENET-HK-01`。
使用 `{region*}` 后不应再追加 `{exit_is_cn}`，否则会重复标记。

`{exit_is_cn}` 保留兼容：按上述相同条件输出 `*`，
贴附前一个非空命名字段，不额外添加连接符。Premium 页面中的 `ad-free` 文案不是实际无广告验证。
例如 `f={prefix:ENET}{region}{i:2d}{tag:Home=家宽|home}{exit_is_cn}` 输出
`ENET-HK-02*`；正常、未知或未检测时名称不变。此为已有结果的展示，不新增网络检测方法。

测试：`node --test sub-store/scripts/parser.google.test.js`。

### 名称识别缓存

名称到地区的缓存最多保留 10,000 条，超过时按插入顺序淘汰最早条目；命中不会重排或单独触发持久化写入。加载旧缓存时会自动收敛到该上限。淘汰只会使名称下次重新识别，不改变识别规则或输出；原有缓存有效期不变。

### 命名占位符

| 占位符 | 说明 |
|--------|------|
| `{region}` / `{region_code}` | 地区代码，如 HK、TW、JP |
| `{region_flag}` | 国旗 emoji，如 🇭🇰 |
| `{region_name}` / `{region_name_cn}` | 英文/中文地区名 |
| `{tag}` | 自动检测的标签（IPLC、UDPN、HOME） |
| `{tag:XXX}` | 动态检测，名称含 XXX 时输出 XXX |
| `{tag:输出=关键词1\|关键词2}` | 自定义匹配规则，命中后输出指定内容 |
| `{index:2d}` / `{i:2d}` | 地区内序号，补零格式化 |
| `{multiplier}` | 保留原始节点名明确标出的流量倍率，例如 `2x`、`1.5×`、`2 倍`；只输出大于 1 的倍率 |
| `{latency}` | 探测延迟 |
| `{original}` | 原始名称 |

### 格式化示例

```
f={region}{i:2d}{tag}&c=-   →  HK-01-IPLC, SG-02-UDPN
f={region_flag} {region}&c=  →  🇭🇰HK, 🇯🇵JP
f={region}-{i:02d}&c=-        →  HK-01, JP-02
f={region}{i:2d}{tag:Home=家宽|home}&c=-  →  JP-01-Home
f={prefix:ENET}{region*}{i:2d}{tag:Home=家宽|home}{multiplier} → ENET-HK*-01-2x
```

倍率为空时不会添加连接符。它只保留供应商在节点名上明确标出的信息，不检测实际计费，也不改变策略组选节点逻辑。

### 排序示例

```
s=region:HK,SG,JP:asc|index:asc       指定地区优先顺序，再按序号
s=tag:Plus:desc|index:asc             原始名称含 Plus 的节点优先
s=has_tag:desc|index:asc              有主标签（IPLC/UDPN/HOME）的节点优先
s=region:HK,SG,JP:asc|tag:Plus:desc|index:asc
```

### 探测策略

- 名称可识别地区的节点默认跳过探测（`probe_all=true` 可强制全探）
- 探测成功结果会缓存，失败结果不缓存
- 探测失败的节点标记 `_failed=true`，本脚本不移除，交由下游环节处理

清除缓存：在 Sub-Store 设置中操作"刷新"（会调用 `revokeAll`）
