export function StaticWaveform(props: { bars?: number; height?: number; seed?: number }) {
  return <div data-bars={props.bars} data-height={props.height} data-seed={props.seed} />;
}
