import type { ContinentId } from '../universeRegistry';

/**
 * Layer 06 Foreground Framing Characters & Environmental Props
 * delivering full visual parity across all 3 Continents (Core, Business, Frontier).
 */
export function ContinentForegroundProps({ continentId }: { continentId: ContinentId }) {
  if (continentId === 'the-core') {
    return (
      <>
        <image
          href="/assets/illustrations/characters/rocksoul.svg"
          x="18"
          y="756"
          width="178"
          height="196"
          preserveAspectRatio="xMidYMax meet"
        />
        <image
          href="/assets/illustrations/characters/craft-cat.svg"
          x="1445"
          y="792"
          width="126"
          height="148"
          preserveAspectRatio="xMidYMax meet"
        />
      </>
    );
  }

  if (continentId === 'the-business') {
    return (
      <>
        {/* Dockside Harbor Foreground Props & Rocks Mascot */}
        <image
          href="/assets/illustrations/environmental/street-lamp.svg"
          x="22"
          y="632"
          width="88"
          height="156"
          preserveAspectRatio="xMidYMax meet"
        />
        <image
          href="/assets/illustrations/characters/rocks-mascot.svg"
          x="74"
          y="768"
          width="156"
          height="176"
          preserveAspectRatio="xMidYMax meet"
        />
        <image
          href="/assets/illustrations/environmental/crate-stack.svg"
          x="1398"
          y="798"
          width="162"
          height="142"
          preserveAspectRatio="xMidYMax meet"
        />
        <image
          href="/assets/illustrations/environmental/crown-banner.svg"
          x="1484"
          y="622"
          width="86"
          height="154"
          preserveAspectRatio="xMidYMax meet"
        />
      </>
    );
  }

  // Continent III — The Frontier
  return (
    <>
      <image
        href="/assets/illustrations/environmental/dish-antenna.svg"
        x="14"
        y="642"
        width="108"
        height="132"
        preserveAspectRatio="xMidYMax meet"
      />
      <image
        href="/assets/illustrations/characters/muthenroshi.svg"
        x="68"
        y="768"
        width="166"
        height="178"
        preserveAspectRatio="xMidYMax meet"
      />
      <image
        href="/assets/illustrations/environmental/conduit-pipe.svg"
        x="1338"
        y="836"
        width="124"
        height="108"
        preserveAspectRatio="xMidYMax meet"
      />
      <image
        href="/assets/illustrations/characters/craft-bot.svg"
        x="1434"
        y="772"
        width="144"
        height="172"
        preserveAspectRatio="xMidYMax meet"
      />
      <image
        href="/assets/illustrations/environmental/signal-light.svg"
        x="1496"
        y="620"
        width="76"
        height="142"
        preserveAspectRatio="xMidYMax meet"
      />
    </>
  );
}
