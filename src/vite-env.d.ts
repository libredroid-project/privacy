/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly APP_SCREEN_URLS: Record<import("./three/choreography").AppScreenId, string>;
}

declare module "virtual:benchmark-names" {
  const loaders: import("./lib/benchmark-names").NameLoader[];
  export default loaders;
}
