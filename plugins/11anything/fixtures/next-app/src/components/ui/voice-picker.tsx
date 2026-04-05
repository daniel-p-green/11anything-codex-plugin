export function VoicePicker(props: {
  onValueChange?: (value: string) => void;
  value?: string;
  voices?: unknown[];
}) {
  return <div data-value={props.value} data-count={props.voices?.length ?? 0} />;
}
