import { HeaderActionsProvider } from "@agent-native/toolkit/app-shell";

import { Shell } from "@/components/klaro/Shell";

export function Layout({ children }) {
  return (
    <HeaderActionsProvider>
      <Shell>{children}</Shell>
    </HeaderActionsProvider>
  );
}
