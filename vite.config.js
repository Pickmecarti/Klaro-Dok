import { agentNative } from "@agent-native/core/vite";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

const reactRouterPlugins = reactRouter ;
const agentNativePlugins = agentNative 

;
export default defineConfig({
  optimizeDeps: {
    entries: [
      "app/entry.client.jsx",
      "app/root.jsx",
      "app/components/layout/{Layout,Sidebar}.jsx",
      "app/components/chat/ChatRouteContent.jsx",
      "app/routes/{home,chat.$threadId}.jsx",
    ],
  },
  plugins: [
    ...reactRouterPlugins(),
    ...agentNativePlugins({
      ssrStubs: ["shiki"],
    }),
  ],
});
