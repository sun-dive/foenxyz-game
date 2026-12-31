# foenxyz

foenxyz is a phoenix game on Bitcoin SV, played on foen.xyz. An egg hatches, the phoenix grows, and at the end of its
life it bursts into light and leaves an egg.

This repository holds the game's code: the farm you walk round on foen.xyz, and the server that keeps it.

## What is here

- `site/game`: the farm page. It draws each egg and phoenix from its own locking script, with the drawing code the
  genesis egg carries. Tap one to replay its life, scan its DNA, or buy it if it has a price.
- `site/game/pet`: one egg or phoenix in 3D with its 42 traits: your own, opened from your wallet, or one you scanned on
  the farm. An egg's DNA scan shows the traits it already has, before it hatches. Your own phoenix goes on from here to
  the AR page.
- `site/game/ar`: the AR page. Your phoenix stands on your own table, seen through your phone's camera, to play with and
  to film.
- `site/farm-server`: the farm's server. It reads the chain and walks each egg and phoenix back to the very first egg.
- `render/`: the drawing code, and the genesis's files as minted: the page that draws every egg and phoenix, the rules,
  the 42 traits and the covenant in BASIC.
- `checks/`: the checks that hold the farm to the wallet's own reading.

## Check it yourself

This repository is public so that anyone can check the code foen.xyz runs.

- The farm page runs these files as they are. There is no build step.
- Every egg and phoenix proves its own history. The farm walks it back to the very first egg: each spend must put it
  where its covenant puts it, and the first egg, and each egg a phoenix hatched from, are proved in their blocks by
  Merkle proofs. That is simplified payment verification, as the Bitcoin white paper describes it, and any block
  explorer or node can supply that history.
- The rules every egg and phoenix obeys are in its own script. The covenant is written in BASIC
  (`render/genesis/foenxyz-covenant.bas`), and the genesis egg carries it with the compiler that turns it into Bitcoin
  Script, so the script can be checked from the chain alone.

The checks read three repositories cloned beside this one, in a folder named `GitHub`: `jetmora`, `PharLap2` and
`foenxyz-wallet`.

```
node checks/farm-check/farm-check.mjs        the farm's reading, held to the wallet's
node checks/farm-check/walk-pin.mjs          the farm's walk, held to the wallet's
node checks/farm-check/stream-check.mjs      the farm's requests
node checks/farm-check/site-check.mjs        the farm's site, run by php -S on recorded answers
node checks/home/home-check.mjs              the farm page
node checks/home/sound-check.mjs             the farm's sound, heard in headless Chromium
node checks/home/scan-check.mjs              the farm's DNA scan, driven in headless Chromium
node checks/ar/ar-check.mjs                  the AR page, driven in headless Chromium
node checks/pet/pet-check.mjs                your own egg or phoenix in 3D, driven in headless Chromium
node checks/table-check/table-check.mjs out  the table page, filmed; then bash checks/table-check/measure.sh out/A.mp4
```

## Licence

The game's own code: Business Source License 1.1, becoming the Apache License 2.0 on 2030-09-09. You may read it,
change it and use it; the one thing you may not do is offer a competing game or token built from it. The drawing code
and the genesis's files: MIT. The full texts are in `LICENSE`; third-party code is in `NOTICE`.

© 2026 sun-dive
