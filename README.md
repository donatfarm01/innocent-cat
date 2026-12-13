# The Cat Is Innocent

[![make.fun bounty](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c.svg)](https://make.fun/c/u-ikancesi-one-image-the-cat-is-innocent-12088b7c)
[![rank](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c/donatfarm01/innocent-cat/rank.svg)](https://make.fun/c/u-ikancesi-one-image-the-cat-is-innocent-12088b7c)
[![reward](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c/donatfarm01/innocent-cat/reward.svg)](https://make.fun/c/u-ikancesi-one-image-the-cat-is-innocent-12088b7c)

An entry for the make.fun bounty
[One Image: The Cat Is Innocent](https://make.fun/c/u-ikancesi-one-image-the-cat-is-innocent-12088b7c).

A prim orange cat in a tilted party hat sits with its eyes serenely shut
beside a birthday cake with a wedge missing and a pawprint pressed into the
frosting. A trail of pink frosting pawprints walks across the rug straight
to the cat — whose muzzle and front paw are still wearing the frosting.
It saw nothing. It touched nothing.

## Run

```sh
node main.ts            # writes /output/entry.png
node main.ts out.png    # writes to a path of your choice
```

`main.ts` is self-contained (Node 22+, no dependencies, no network, no
assets): flat shapes are rasterised with 2x supersampling and encoded as a
1024x1024 PNG using node's zlib. Output is deterministic — every run
produces byte-identical bytes.
