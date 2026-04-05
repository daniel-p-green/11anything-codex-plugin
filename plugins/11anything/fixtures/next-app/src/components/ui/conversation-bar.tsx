export function ConversationBar(props: {
  agentId?: string;
  className?: string;
}) {
  return <div className={props.className} data-agent-id={props.agentId} />;
}
