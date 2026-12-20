import { defineConfig } from "vite";
export default defineConfig({
  root: "ui",
  build: { outDir: "../dist", emptyOutDir: true, target: "es2022" },
  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3913",
        changeOrigin: true,
        configure(proxy) {
          proxy.on("proxyReq", (req) => {
            if (req.getHeader("origin") === "http://127.0.0.1:5173")
              req.setHeader("origin", "http://127.0.0.1:3913");
          });
        },
      },
    },
    strictPort: true,
  },
});
