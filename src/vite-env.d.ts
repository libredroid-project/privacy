/// <reference types="vite/client" />

declare module "virtual:benchmark-names" {
  const loaders: import("./lib/benchmark-names").NameLoader[];
  export default loaders;
}
