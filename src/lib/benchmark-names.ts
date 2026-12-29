export type DeviceNames = Readonly<Record<string, string>>;
export type NameLoader = {
  first: string;
  last: string;
  load: () => Promise<{ default: DeviceNames }>;
};

// Keeping adjacent model codes together improves compression for related devices.
export function groupNames(catalog: DeviceNames) {
  const size = 600;
  const keys = Object.keys(catalog).sort();
  const groups = [];
  for (let i = 0; i < keys.length; i += size) {
    const codes = keys.slice(i, i + size);
    const entries = Object.fromEntries(codes.map(code => [code, catalog[code]]));
    groups.push({ first: codes[0], last: codes[codes.length - 1], entries });
  }
  return groups;
}

export async function resolveNames(codes: string[], loaders: NameLoader[]): Promise<DeviceNames> {
  const needed = new Set<NameLoader>();
  for (const raw of codes) {
    const code = raw.trim().toUpperCase();
    const group = loaders.find(({ first, last }) => code >= first && code <= last);
    if (group) needed.add(group);
  }
  const loaded = await Promise.allSettled([...needed].map(group => group.load()));
  const names: Record<string, string> = Object.create(null);
  for (const result of loaded) {
    // When a group is unavailable, the original code remains visible and searchable.
    if (result.status === "fulfilled") Object.assign(names, result.value.default);
  }
  return names;
}
