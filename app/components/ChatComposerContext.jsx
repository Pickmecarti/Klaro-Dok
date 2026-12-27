import { useT } from "@agent-native/core/client/i18n";
import { IconMessages } from "@tabler/icons-react";

export function useChatComposerMenuItems() {
  const t = useT();
  return [
    {
      id: "reference-chat",
      label: t("composerSources.reference"),
      icon: <IconMessages />,
      section: "context",
      order: 20,
      referenceType: "chat",
      referencePicker: { source: "chats", referenceType: "chat" },
    },
  ];
}

export function ChatComposerContextProvider({ children }) {
  return children({
    menuItems: useChatComposerMenuItems(),
    contextItems: [],
    onRemoveContextItem: () => {},
    prepareSubmission: async (snapshot) => snapshot,
    submissionAccepted: () => {},
  });
}
