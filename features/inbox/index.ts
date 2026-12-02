export { InboxWorkspace } from "./components/inbox-workspace";
export {
  assignConversationAction,
  openOrCreateConversationAction,
  setConversationReadStateAction,
  updateConversationStatusAction,
} from "./actions/inbox.action";
export { sendMessageAction } from "./actions/message.action";
export * from "./schemas/inbox.schema";
export * from "./services/inbox.client.service";
export { isServiceWindowActive } from "./services/service-window.helpers";

