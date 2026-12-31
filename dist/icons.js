const paths = {
  hands:
    '<path d="M7.9 12V5.5a1.58 1.58 0 0 1 3.16 0V11m0-5.5v-2a1.62 1.62 0 0 1 3.24 0V11m0-5.6a1.6 1.6 0 0 1 3.2 0v6.35m0-3.85a1.55 1.55 0 0 1 3.1 0v6.7a7.34 7.34 0 0 1-7.34 7.32h-.5c-3.23 0-4.7-1.18-6.34-3.53l-3.58-5.31a1.87 1.87 0 0 1 2.88-2.33l2.18 2.62V12"/>',
  section: '<circle cx="12" cy="12" r="9.5"/><path d="M12 2.5v19M5 5.5l7 7M8 3.5l4 4m-9 2 9 9M3 15l5 5"/>',
  book: '<path d="M12 6.5Q6 3 2 4.75v14q4-1.75 10 1.75 6-3.5 10-1.75v-14Q18 3 12 6.5v14"/>',
  sound: '<path d="M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4"/>',
  silent: '<path d="M2 11v2m4-5v8m4-10v12m4-9v6m4-7v8m4-5v2M3 3l18 18"/>',
  help: '<circle cx="12" cy="12" r="9.3"/><path d="M9.25 9a2.77 2.77 0 1 1 4.08 2.45C12.45 12 12 12.58 12 13.5M12 16.7v.1" stroke-width="2"/>',
  gallery:
    '<rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/><rect x="14" y="14" width="7" height="7" rx="1.2"/>',
  fire: '<path d="M12 22c-4.65 0-8.06-3.17-8.06-7.83C3.94 11 5.1 9.28 7 7c-.08 2.1.74 3.45 1.97 3.9C12 8.38 12.45 4.7 11.17 2c5 1.7 8.9 7.48 8.9 12.07C20.07 18.65 16.7 22 12 22Z"/><path d="M11.9 21.8c-1.94 0-3.56-1.52-3.56-3.65 0-2.64 3.59-3.69 4.08-6.08 4.24 5.3 3.46 9.73-.52 9.73Z"/>',
  undo: '<path d="m8 4-5 5 5 5M3 9h11.5a6 6 0 0 1 0 12H11" transform="translate(0 -1)"/>',
  redo: '<path d="m16 4 5 5-5 5M21 9H9.5a6 6 0 0 0 0 12H13" transform="translate(0 -1)"/>',
  reset: '<path d="M3.5 4v6h6M4 9.2A8.6 8.6 0 1 1 4 15"/>',
  pause:
    '<rect fill="currentColor" stroke="none" x="5" y="4" width="4.5" height="16" rx="1"/><rect fill="currentColor" stroke="none" x="14.5" y="4" width="4.5" height="16" rx="1"/>',
  play: '<path d="M6 4Q6 2 8 3L21 11Q22.5 12 21 13L8 21Q6 22 6 20Z" stroke="none" fill="currentColor"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
  download: '<path d="m12 3v12M7 10l5 5 5-5M3 16v3q0 2 2 2h14q2 0 2-2v-3"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  erase: '<path d="m3 14 11-11q1-1 2 0l5 5q1 1 0 2L10 21H8l-5-5q-1-1 0-2ZM7 10l7 7M10 21h11"/>',
  clear: '<circle cx="12" cy="12" r="9"/><path d="M18.35 5.65 5.65 18.35"/>',
};

const sketches = {
  center:
    '<path d="M5 32q2-18 19-18t19 18c0 7-38 7-38 0ZM9 22q15 6 30 0M6 29q18 7 36 0M3 37q0 5 21 5t21-5M24 4v9M20 8l4 5 4-5"/>',
  open: '<ellipse cx="24" cy="19" rx="19" ry="6"/><ellipse cx="24" cy="19" rx="9" ry="2.8"/><path d="M5 19q1 11 6 18 13 6 26 0 5-7 6-18M7 29q17 7 34 0M24 2v9m-5-5 5 5 5-5"/>',
  shape:
    '<ellipse cx="24" cy="7" rx="9" ry="2.5"/><path d="M15 7c6 9-7 10-7 21 0 7 5 10 9 14q7 2 14 0c4-4 9-7 9-14 0-11-13-12-7-21M8 27q16 6 32 0M10 34q14 5 28 0M14.5 16q9.5 3 19 0"/>',
  pull: '<ellipse cx="24" cy="5.8" rx="6.4" ry="1.8"/><path d="M17.6 6c4 8 1.5 13-3 19-4.8 6.4-2 12.6 2.5 17q6.9 2 13.8 0c4.5-4.4 7.3-10.6 2.5-17-4.5-6-7-11-3-19M14 26q10 4 20 0M12.5 33q11.5 4 23 0M6 22V9m-4 4 4-4 4 4M42 22V9m-4 4 4-4 4 4"/>',
  pinch:
    '<ellipse cx="24" cy="17" rx="17" ry="4.3"/><path d="M7 17c0 12 4 16 10 20v3q7 2 14 0v-3c6-4 10-8 10-20M17 37q7 2 14 0M4 6l7 5m-1-6 1 6-6 .5M44 6l-7 5m1-6-1 6 6 .5M11 30q13 4 26 0"/>',
  smooth:
    '<path d="M5 28C3 23 7 17 15 14s18-5 23-2c4 2 6 7 5 11s-6 10-17 13C12 40 7 35 5 28ZM5 23c1 11 14 9 22 6s15-8 15-13M16 21l1-1m6-2h1m2 6h1m5-8h1"/><path d="M5 41q14 4 25-1t12-10"/>',
  trim: '<g transform="rotate(43 24 24)"><path d="M21 20c0-6-7-10-7-17 0-5 20-5 20 0 0 7-7 11-7 17M20 20h8v25c0 5-8 5-8 0ZM20 24h8M20 28h8M23 43V31"/></g>',
  carve:
    '<path d="m7 36 20-20 5 5-20 20q-2 2-5 0-2-2 0-5Zm20-20 6-6 10-5-5 10-6 6m-9-1 5 5m-8-2 5 5M25 41q6-7 17-8m-11 9 8-3"/>',
  paint:
    '<path d="m19 26 6 6L42 8c2-3 0-5-3-3ZM19 26l-4 4 6 6 4-4m-10-2C6 31 10 39 4 42c9 2 17-1 17-6M8 42q7-2 9-7M22 23l6 5"/>',
  glaze:
    '<path d="M24 4C19 13 10 21 10 30a14 14 0 0 0 28 0c0-9-9-17-14-26ZM15 30a9 9 0 0 0 9 9M38 4c0 4 2 6 6 6-4 0-6 2-6 6 0-4-2-6-6-6 4 0 6-2 6-6Z"/>',
};
export function icon(name) {
  const dim = sketches[name] ? 48 : 24;
  return (
    '<svg aria-hidden="true" viewBox="0 0 ' +
    dim +
    ' ' +
    dim +
    '" fill="none" stroke="currentColor" stroke-width="' +
    (dim === 48 ? '1.65' : '1.7') +
    '" stroke-linecap="round" stroke-linejoin="round">' +
    (sketches[name] || paths[name]) +
    '</svg>'
  );
}
