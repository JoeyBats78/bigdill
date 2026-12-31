// Drawn for Big Dill: icons (24px strokes) and food pictures (100px).
const I = {
 "home": "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
 "meals": "M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 3c-3 2-3 8 0 9v9",
 "plus": "M12 5v14M5 12h14",
 "kit": "M6 3h12v18H6zM6 10h12M9 6v1M9 13v3",
 "list": "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
 "mic": "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
 "bar": "M4 5v14M8 5v14M11 5v14M15 5v14M17 5v14M20 5v14",
 "search": "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4",
 "back": "M15 5l-7 7 7 7",
 "check": "M5 12l5 5 9-10",
 "heart": "M12 20C2 13 4 5 9 5c2 0 3 2 3 2s1-2 3-2c5 0 7 8-3 15z",
 "clock": "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2",
 "cart": "M3 4h3l2 11h10l2-8H7M9 19h.01M17 19h.01",
 "x": "M6 6l12 12M18 6L6 18",
 "minus": "M5 12h14",
 "next": "M9 5l7 7-7 7",
 "trash": "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
 "scale": "M4 5h16v15H4zM8 9a6 6 0 0 1 8 0l-2 3h-4z",
 "drop": "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z",
 "edit": "M4 20h4L19 9l-4-4L4 16z",
 "cam": "M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z",
 "book": "M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14",
 "mark": "M7 3h10v18l-5-4-5 4z",
 "file": "M6 3h8l4 4v14H6zM14 3v4h4M12 11v6M9.5 14.5L12 17l2.5-2.5",
 "turn": "M19 12a7 7 0 1 1-2-5M17 3v4h-4",
 "torch": "M8 3h8v5l-2 3v10h-4V11L8 8z"
};
const F = {
 "bowl": "<circle cx=\"50\" cy=\"53\" r=\"44\" fill=\"#0C3B25\" opacity=\".14\"></circle><circle cx=\"50\" cy=\"50\" r=\"44\" fill=\"#fff\"></circle><circle cx=\"50\" cy=\"50\" r=\"34\" fill=\"#EAF6EC\"></circle><circle cx=\"50\" cy=\"50\" r=\"33\" fill=\"#FFF6DC\"></circle><path d=\"M18 45a33 33 0 0 1 36-28L50 52Z\" fill=\"#46B85A\"></path><path d=\"M25 34l10 5M34 25l7 9M45 20l1 11\" stroke=\"#8BE07F\" stroke-width=\"4\" stroke-linecap=\"round\"></path><g fill=\"#E8954A\"><rect x=\"50\" y=\"24\" width=\"15\" height=\"42\" rx=\"7\" transform=\"rotate(18 57 45)\"></rect><rect x=\"65\" y=\"30\" width=\"14\" height=\"38\" rx=\"7\" transform=\"rotate(18 72 49)\"></rect></g><path d=\"M52 34l9 4M50 45l9 4M66 44l9 4M63 54l9 4\" stroke=\"#B75E22\" stroke-width=\"3\" stroke-linecap=\"round\"></path><circle cx=\"35\" cy=\"66\" r=\"11\" fill=\"#FFD93B\"></circle><circle cx=\"35\" cy=\"66\" r=\"8\" fill=\"#FFF0A0\"></circle><path d=\"M35 58v16M27 66h16M29 60l12 12M41 60L29 72\" stroke=\"#FFD93B\" stroke-width=\"1.6\"></path>",
 "egg": "<circle cx=\"50\" cy=\"53\" r=\"44\" fill=\"#0C3B25\" opacity=\".14\"></circle><circle cx=\"50\" cy=\"50\" r=\"44\" fill=\"#fff\"></circle><circle cx=\"50\" cy=\"50\" r=\"34\" fill=\"#EAF6EC\"></circle><rect x=\"22\" y=\"27\" width=\"50\" height=\"50\" rx=\"13\" fill=\"#C9813F\"></rect><rect x=\"26\" y=\"29\" width=\"43\" height=\"43\" rx=\"10\" fill=\"#F4CE8C\"></rect><path d=\"M31 37q18-9 33 1q5 14-1 27q-16 8-31 0q-6-14-1-28Z\" fill=\"#8FD14F\"></path><path d=\"M34 45q5-12 17-9q14 2 11 14q-1 13-15 12q-16-2-13-17Z\" fill=\"#fff\"></path><circle cx=\"48\" cy=\"49\" r=\"8\" fill=\"#FFB91F\"></circle><circle cx=\"45\" cy=\"46\" r=\"2.4\" fill=\"#FFE58F\"></circle>",
 "yog": "<circle cx=\"50\" cy=\"53\" r=\"44\" fill=\"#0C3B25\" opacity=\".14\"></circle><circle cx=\"50\" cy=\"50\" r=\"44\" fill=\"#fff\"></circle><circle cx=\"50\" cy=\"50\" r=\"34\" fill=\"#EAF6EC\"></circle><circle cx=\"50\" cy=\"50\" r=\"31\" fill=\"#FFF\"></circle><circle cx=\"50\" cy=\"50\" r=\"27\" fill=\"#FBE9F3\"></circle><path d=\"M30 50q10-14 22-4t20-4\" stroke=\"#fff\" stroke-width=\"6\" fill=\"none\" stroke-linecap=\"round\"></path><g fill=\"#5B6BE0\"><circle cx=\"42\" cy=\"62\" r=\"6\"></circle><circle cx=\"54\" cy=\"66\" r=\"6\"></circle><circle cx=\"64\" cy=\"58\" r=\"6\"></circle></g><path d=\"M36 30q8-5 12 3q-3 10-9 12q-8-6-3-15ZM56 31q8-3 11 5q-4 9-10 9q-6-6-1-14Z\" fill=\"#FF5A5F\"></path>",
 "beef": "<circle cx=\"50\" cy=\"53\" r=\"44\" fill=\"#0C3B25\" opacity=\".14\"></circle><circle cx=\"50\" cy=\"50\" r=\"44\" fill=\"#fff\"></circle><circle cx=\"50\" cy=\"50\" r=\"34\" fill=\"#EAF6EC\"></circle><path d=\"M24 46q4-20 25-20q26 0 27 20q0 13-14 14q-9 0-15 7q-24 4-23-21Z\" fill=\"#8A3B2B\"></path><path d=\"M30 46q4-14 20-14q19 0 20 13q-1 8-10 8q-9 1-15 7q-16 1-15-14Z\" fill=\"#E4695B\"></path><path d=\"M40 44l8 6M52 38l8 6\" stroke=\"#FFC2B5\" stroke-width=\"3.5\" stroke-linecap=\"round\"></path><g fill=\"#3FAE52\"><circle cx=\"60\" cy=\"70\" r=\"7\"></circle><circle cx=\"70\" cy=\"65\" r=\"7\"></circle><circle cx=\"69\" cy=\"75\" r=\"6\"></circle></g>",
 "pickle": "<path d=\"M33 24c8-15 31-14 36 3 3 10-1 16 0 26 1 11 4 17-1 25-8 13-29 13-36 1-5-8-2-15-2-26 0-10-2-20 3-29Z\" fill=\"#1E9E4F\"/><path d=\"M36 26c7-12 25-12 29 3 3 9-1 15 0 24 1 10 3 15-1 22-7 10-23 10-28 0-4-7-2-13-2-23 0-9-2-18 2-26Z\" fill=\"#5FD35A\"/><g fill=\"#2FA84F\"><circle cx=\"44\" cy=\"26\" r=\"2.6\"/><circle cx=\"58\" cy=\"30\" r=\"2.2\"/><circle cx=\"40\" cy=\"66\" r=\"2.6\"/><circle cx=\"60\" cy=\"68\" r=\"2.8\"/><circle cx=\"50\" cy=\"77\" r=\"2.3\"/></g><circle cx=\"43\" cy=\"44\" r=\"6.5\" fill=\"#fff\"/><circle cx=\"59\" cy=\"44\" r=\"6.5\" fill=\"#fff\"/><circle cx=\"44.500\" cy=\"45\" r=\"3.300\" fill=\"#0C3B25\"/><circle cx=\"57.500\" cy=\"45\" r=\"3.300\" fill=\"#0C3B25\"/><path d=\"M43 55q8 9 16 0Z\" fill=\"#0C3B25\"/><path d=\"M48 57.500q3 3 6 0\" stroke=\"#FF7D5C\" stroke-width=\"2.500\" fill=\"none\"/>"
};
export const ic = (n, s = 24, w = 2.2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[n]}"/></svg>`;
export const art = (n, s) => `<svg width="${s}" height="${s}" viewBox="0 0 100 100" aria-hidden="true">${F[n]}</svg>`;
