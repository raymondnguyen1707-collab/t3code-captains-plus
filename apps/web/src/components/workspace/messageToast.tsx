import type { MessageAppId } from "./messages.logic";
import { MessageIcon } from "./ViewIcon";

/** A message shown in T3. A press anywhere on it opens the conversation. */
export const messageToast = (
  app: MessageAppId,
  heading: string,
  body: string,
  onPress: () => void,
) => ({
  timeout: 8_000,
  title: (
    <button
      type="button"
      onClick={onPress}
      className="line-clamp-2 cursor-pointer text-start outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
    >
      {heading}
    </button>
  ),
  description: body,
  data: { leadingIcon: <MessageIcon app={app} /> },
});
