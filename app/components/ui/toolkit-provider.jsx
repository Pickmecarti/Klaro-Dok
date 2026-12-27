import { ToolkitProvider } from "@agent-native/toolkit/provider";

import { Button } from "@/components/ui/button";
import { designSystem } from "@/design-system";

const components = {
  Button: Button,
};

export function AppToolkitProvider({ children }) {
  return (
    <ToolkitProvider components={components} designSystem={designSystem}>
      {children}
    </ToolkitProvider>
  );
}
