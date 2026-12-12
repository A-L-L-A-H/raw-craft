# Changelog

## [4.1.1](https://github.com/A-L-L-A-H/raw-craft/compare/v4.1.0...v4.1.1) (2026-12-12)


### Bug Fixes

* **ci:** accept the bot author logins the release pull request actually uses ([cd6cea4](https://github.com/A-L-L-A-H/raw-craft/commit/cd6cea4ac20d96a7c2d18b7bbbb97234a71e0efa))
* **ci:** fold the branch guard into CI so one dispatch produces every gate ([9901ffb](https://github.com/A-L-L-A-H/raw-craft/commit/9901ffbb5b62bc7fac05b5ffb8c35952eb3561f5))
* **ci:** let the gate waiter read the most recent check-run per name ([5c428b7](https://github.com/A-L-L-A-H/raw-craft/commit/5c428b7d6dcb1bf8728ccd1f183eed9f82d94725))
* **ci:** match the bot author by identity rather than by exact login ([3ae8e51](https://github.com/A-L-L-A-H/raw-craft/commit/3ae8e516543fb75bb35b1a53796ea9e16944787e))
* **ci:** retry the dev sync against a moved branch ([1c1189a](https://github.com/A-L-L-A-H/raw-craft/commit/1c1189a5c99c4a6da11cb5a48cc13e7939469c6b))
* **ci:** sync dev with main before judging a promotion ([fbd06a8](https://github.com/A-L-L-A-H/raw-craft/commit/fbd06a83330bbe906a06107577f839d076ef5506))
* **ci:** trim the pull request trigger to the events that change the head ([359567c](https://github.com/A-L-L-A-H/raw-craft/commit/359567c433be96040e11eeb03faaf8e4c70a1377))
* **release:** gate the release pull request on real checks instead of an admin merge ([80a6789](https://github.com/A-L-L-A-H/raw-craft/commit/80a6789bf730437799c307b06fbeecd028580225))


### Miscellaneous Chores

* **release:** sync the version file with the 4.1.0 release ([b5ed1dd](https://github.com/A-L-L-A-H/raw-craft/commit/b5ed1dd5abf905ef2c0a4fc1ed28315a8841cb61))
* **sync:** merge main into dev ([fe71987](https://github.com/A-L-L-A-H/raw-craft/commit/fe7198711681a899f9609cff728f827c2b338b3e))

## [4.1.0](https://github.com/A-L-L-A-H/raw-craft/compare/v4.0.0...v4.1.0) (2026-12-12)


### Features

* **api:** support zero-bloat solo local cold start and modular auth plugins ([c0989b0](https://github.com/A-L-L-A-H/raw-craft/commit/c0989b0c28e81d197ea45d2b2c171427bdc243db))
* **ci:** add autonomous CI, dev-to-main promotion, and release-please bot ([fccad1e](https://github.com/A-L-L-A-H/raw-craft/commit/fccad1e344bff087a2d8914672e8b8aba5394bb8))
* **coding-agent:** integrate offline eval arena and persistent telemetry ([db2095d](https://github.com/A-L-L-A-H/raw-craft/commit/db2095d70d4978530a850f30d1dcf54f94244228))
* **core:** initialize CRAFT platform configuration and frontend shell ([9f1619a](https://github.com/A-L-L-A-H/raw-craft/commit/9f1619abc94d5a53ac6a6da4c5efdfa4bc8df617))
* **core:** upgrade workspace to version 4.0.0 and expand Bellum universe models ([404d4d5](https://github.com/A-L-L-A-H/raw-craft/commit/404d4d5784e64d2de4027dd4792c8ee240b3d25c))
* **kernel:** add contract validation, table row click handler, and addon mutations ([9303a6d](https://github.com/A-L-L-A-H/raw-craft/commit/9303a6d1b3210542928fc0fef8664206de0be826))
* **web,api:** integrate internationalization, configuration, and Next.js setup ([3560493](https://github.com/A-L-L-A-H/raw-craft/commit/3560493e20c0c8494d526a9ca8145db6dc170756))
* **world:** upgrade to multi-continent universe architecture ([90f2cd0](https://github.com/A-L-L-A-H/raw-craft/commit/90f2cd0f34e0b72709e6051b4063f36a6e64664c))


### Bug Fixes

* **ci:** allow the release-please bot to open its release PR against main ([23f555a](https://github.com/A-L-L-A-H/raw-craft/commit/23f555a48b85bb897656d0ed060346629cdcb614))
* **ci:** dispatch the branch sync explicitly after a promotion merge ([b198fdc](https://github.com/A-L-L-A-H/raw-craft/commit/b198fdc254dded3208602bb5da9ad296980dab44))
* **ci:** grant the release workflow issues write for release notes ([debfd0d](https://github.com/A-L-L-A-H/raw-craft/commit/debfd0d1cb7748773d366209da008bc49e726939))
* **ci:** key the promotion concurrency group per run attempt ([dae0086](https://github.com/A-L-L-A-H/raw-craft/commit/dae0086af4e3e133f607f9f7969f40bace2224c9))
* **ci:** key the release concurrency group per run attempt ([18929b2](https://github.com/A-L-L-A-H/raw-craft/commit/18929b2e57f8c85b6d39083299a0da8d5ea5b624))
* **ci:** make the asset pipeline and secret scan pass without ImageMagick ([cb41125](https://github.com/A-L-L-A-H/raw-craft/commit/cb41125cf83b287d2dbcc1bdd0406f9561d3ec3b))
* **ci:** run the pipeline on GitHub-hosted runners ([5d9b045](https://github.com/A-L-L-A-H/raw-craft/commit/5d9b045b6ef6fbe898c26795a5b33992771538dc))


### Documentation

* **ops:** document the autonomous dev-to-main release pipeline ([fc6f714](https://github.com/A-L-L-A-H/raw-craft/commit/fc6f7144a110885d9bf524b5d7c7059cad90eebf))
* **readme:** correct the Doctor pillar count to the restored 11 ([b1367cd](https://github.com/A-L-L-A-H/raw-craft/commit/b1367cdcc8b5daea7ce4414d7d4275709fb5a957))
* **readme:** document the autonomous delivery pipeline ([303b03e](https://github.com/A-L-L-A-H/raw-craft/commit/303b03e7358efce411d18084108539868d30e299))


### Code Refactoring

* modularize packages and add dark mode support ([081a2f2](https://github.com/A-L-L-A-H/raw-craft/commit/081a2f2ada41336db9df946b9b3425f8fc660255))
* optimize app performance and test coverage ([fd11d4c](https://github.com/A-L-L-A-H/raw-craft/commit/fd11d4ced4defac31b55d89417348722215ffa2c))


### Miscellaneous Chores

* **ci:** add a minimal workflow to probe runner scheduling ([ee8ae8a](https://github.com/A-L-L-A-H/raw-craft/commit/ee8ae8afb8e0f70ecb2b0a608ce153e837bca2b5))
* **ci:** retrigger the promotion pipeline after enabling pull request creation ([28dc340](https://github.com/A-L-L-A-H/raw-craft/commit/28dc340773a869d54de0aca4411e75155126a038))
* **release:** add the version file release-please reads for the node strategy ([52b482c](https://github.com/A-L-L-A-H/raw-craft/commit/52b482cc95f08ee2bebb69e94f2f212960f7989f))
* **sync:** merge main into dev ([bb242c0](https://github.com/A-L-L-A-H/raw-craft/commit/bb242c094749540933ee29f7b80e9353704968eb))
