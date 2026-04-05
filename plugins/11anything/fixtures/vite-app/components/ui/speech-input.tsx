export function SpeechInput(props: { children?: React.ReactNode; getToken?: () => Promise<string> }) {
  return <div>{props.children}</div>;
}

export function SpeechInputCancelButton() {
  return null;
}

export function SpeechInputPreview(props: { placeholder?: string }) {
  return <div>{props.placeholder}</div>;
}

export function SpeechInputRecordButton() {
  return null;
}
