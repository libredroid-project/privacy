// Desktop run of tools/benchmark/TrialSmoke on Java 25. Never used as leaderboard input.
// Connected clients, TPS, mean tick ms, worst window p95 ms, cumulative chunks.
export const replay: readonly (readonly [number, number, number, number, number])[] = [
  [1.0, 20.0, 3.1, 8.3, 101.0],
  [4.0, 20.0, 2.8, 4.3, 496.0],
  [8.0, 20.0, 5.4, 8.5, 1120.0],
  [16.0, 20.0, 9.9, 14.6, 2394.0],
  [24.0, 19.99, 11.9, 19.3, 3917.0],
  [36.0, 19.97, 16.8, 23.8, 6266.0],
  [54.0, 20.0, 28.7, 43.1, 9441.0],
  [81.0, 15.28, 48.6, 351.2, 13967.0],
  [67.0, 20.0, 40.9, 56.4, 16851.0],
  [60.0, 19.84, 42.5, 61.1, 19511.0],
  [57.0, 16.14, 51.1, 68.3, 22017.0],
  [55.0, 13.8, 55.2, 95.0, 24327.0],
];
