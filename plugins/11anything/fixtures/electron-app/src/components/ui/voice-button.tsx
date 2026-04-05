export type VoiceButtonState = "idle" | "recording" | "processing";

export function VoiceButton(props: {
  label?: string;
  onPress?: () => void;
  state?: VoiceButtonState;
  trailing?: string;
}) {
  return (
    <button onClick={props.onPress} type="button">
      {props.label} {props.state} {props.trailing}
    </button>
  );
}
