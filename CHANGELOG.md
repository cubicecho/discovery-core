# [1.8.0](https://github.com/cubicecho/discovery-core/compare/v1.7.0...v1.8.0) (2026-12-07)


### Features

* export serialQueue from the main entry, and LOG_PREFIX from ./mdns ([d7db6bb](https://github.com/cubicecho/discovery-core/commit/d7db6bb824b9fdd74759733d97df18bad7256c6f))

# [1.7.0](https://github.com/cubicecho/discovery-core/compare/v1.6.0...v1.7.0) (2026-12-07)


### Features

* export toError from the main entry ([d620540](https://github.com/cubicecho/discovery-core/commit/d620540336bbdd3de8a1756903217b38478b4409))

# [1.6.0](https://github.com/cubicecho/discovery-core/compare/v1.5.0...v1.6.0) (2026-12-07)


### Bug Fixes

* **mdns:** keep the advertiser's log fallback when onError is undefined ([8cedc81](https://github.com/cubicecho/discovery-core/commit/8cedc818dd376291dd1092dc5c0977475f825f8d))
* **mdns:** log a failed stop in createAdvertiser instead of rejecting ([983f259](https://github.com/cubicecho/discovery-core/commit/983f259ef54252ad3c875c7b00ac41751ffa0d05))


### Features

* **mdns:** name the decoded TXT record type DecodedTxt ([1b2188f](https://github.com/cubicecho/discovery-core/commit/1b2188f6c809a66caea75618f508aa0674facb31))

# [1.5.0](https://github.com/cubicecho/discovery-core/compare/v1.4.0...v1.5.0) (2026-12-06)


### Features

* share TXT list helpers, credentials refusals and a multi-endpoint advertiser ([57dc8b8](https://github.com/cubicecho/discovery-core/commit/57dc8b835621975ab50bd35379a16f8c4f366f6f)), closes [#13](https://github.com/cubicecho/discovery-core/issues/13)

# [1.4.0](https://github.com/cubicecho/discovery-core/compare/v1.3.0...v1.4.0) (2026-12-04)


### Features

* **mdns:** fit an instance name to one DNS label ([7babb91](https://github.com/cubicecho/discovery-core/commit/7babb91278a9a22cc040da20c3d0275ece15e692))

# [1.3.0](https://github.com/cubicecho/discovery-core/compare/v1.2.0...v1.3.0) (2026-12-04)


### Features

* **client:** send a request body and read text with fetchText ([9e446ec](https://github.com/cubicecho/discovery-core/commit/9e446ecf22bd4432421801c9dc47d472012c883c))

# [1.2.0](https://github.com/cubicecho/discovery-core/compare/v1.1.0...v1.2.0) (2026-12-02)


### Features

* **mdns:** tell a found host apart from this process's own announcement ([0e89a5c](https://github.com/cubicecho/discovery-core/commit/0e89a5c2bae6aaff1ca93bb9feb682eee206f96c))

# [1.1.0](https://github.com/cubicecho/discovery-core/compare/v1.0.0...v1.1.0) (2026-11-30)


### Bug Fixes

* refuse advertised paths a URL parser reads as another host ([828a819](https://github.com/cubicecho/discovery-core/commit/828a819947f2a17828c1c747364620409aec19d1))
* report a watch handler that throws and keep reading its host ([d42e003](https://github.com/cubicecho/discovery-core/commit/d42e003f7182ba7a82e362f825ee272b6a02e748)), closes [#3](https://github.com/cubicecho/discovery-core/issues/3)


### Features

* keep an entry known through a few failed reads ([d8a06f3](https://github.com/cubicecho/discovery-core/commit/d8a06f381a66be9836798205a1558cb936c98560))
* ship agent docs in the package ([4a29fdf](https://github.com/cubicecho/discovery-core/commit/4a29fdf4d2699010741a257e6e513207c8b5eb14))

# 1.0.0 (2026-11-28)


### Features

* shared core for the cubicecho discovery packages ([09281ab](https://github.com/cubicecho/discovery-core/commit/09281ab350c0f029deef70acacbb2ab6682e071d))
