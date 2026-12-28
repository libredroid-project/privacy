// Same isometric landscape and five client stages as the Android start screen.
function block(x: number, y: number, b: number, h: number, colors: string[], key: string) {
  const d = b / 2;
  return (
    <g transform={`translate(${x} ${y})`} key={key}>
      <path d={`M${-b} 0 L0 ${d} V${d + h} L${-b} ${h}Z`} fill={colors[1]} />
      <path d={`M${b} 0 L0 ${d} V${d + h} L${b} ${h}Z`} fill={colors[2]} />
      <path d={`M${-b} 0 L0 ${-d} ${b} 0 0 ${d}Z`} fill={colors[0]} />
    </g>
  );
}
export function BenchmarkArt() {
  const columns = [];
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const x = (i - j) * 9,
        y = (i + j) * 4.5 - 25;
      const h = i <= 1 && j < 4 ? 25 : j < 3 && i <= 4 ? 17 : i > j && i <= j + 2 ? 3 : 10;
      const id = i + "-" + j;
      const green = (i + j) % 3 === 0 ? "#56e7bc" : "#30c6b3";
      columns.push(
        block(
          x,
          y - h,
          9,
          h + 10,
          h === 3 ? ["#439def", "#2759ae", "#3676d5"] : [green, "#254587", "#3962ab"],
          id,
        ),
      );
      if (h > 3) columns.push(block(x, y - h, 9, 4, [green, "#198792", "#1baf9f"], id + "g"));
      if (["1-2", "3-5", "6-1"].includes(id)) {
        columns.push(block(x, y - h - 11, 2, 10, ["#90b6ee", "#3d589b", "#597ddb"], id + "t"));
        columns.push(block(x, y - h - 19, 7, 10, ["#6aedd2", "#16758e", "#27aeac"], id + "l"));
        columns.push(block(x, y - h - 25, 5, 8, ["#97ffe8", "#37b4af", "#4ce3c8"], id + "f"));
      }
    }
  return (
    <svg viewBox="-156 -115 312 226" aria-hidden="true" className="mx-auto w-full max-w-[340px]">
      <defs>
        <radialGradient id="sky">
          <stop stopColor="#3483df" stopOpacity=".33" />
          <stop offset="1" stopColor="#216ccd" stopOpacity="0" />
        </radialGradient>
        <pattern id="stars" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="6" cy="6" r=".65" fill="#30547a" />
        </pattern>
      </defs>
      <rect x="-155" y="-108" width="310" height="216" fill="url(#stars)" opacity=".55" />
      <circle r="113" fill="url(#sky)" />
      {["#58deff", "#54edc0", "#58deff", "#668bff", "#bf9aff"].map((fill, i) => (
        <circle
          r="94"
          key={i}
          fill="none"
          stroke={fill}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray="83 600"
          transform={`rotate(${130 + 57 * i})`}
        />
      ))}
      {Array.from({ length: 61 }, (_, i) => (
        <path
          key={i}
          d={i % 5 ? "M101 0h3" : "M101 0h7"}
          stroke="#81cffc"
          strokeWidth={i % 5 ? 0.7 : 1.6}
          transform={`rotate(${130 + (280 * i) / 60})`}
        />
      ))}
      {columns}
      {block(-54, -40, 6, 6, ["#a192ff", "#6261c9", "#797fff"], "a")}
      {block(44, -49, 5, 5, ["#85eeff", "#3378c7", "#589aff"], "b")}
      <text y="98" fill="#88d5ff" textAnchor="middle" fontFamily="monospace" fontSize="10" letterSpacing="2">
        1 → 16
      </text>
    </svg>
  );
}
