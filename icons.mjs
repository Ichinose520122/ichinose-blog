const paths = {
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  moon: '<path d="M21 13A9 9 0 0 1 11 3a9.1 9.1 0 1 0 10 10Z"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/>',
  github: '<path fill="currentColor" stroke="none" d="M12 .9a11.4 11.4 0 0 0-3.6 22.2c.6.1.8-.25.8-.56v-2.1c-3.2.7-3.86-1.3-3.86-1.3-.52-1.32-1.27-1.67-1.27-1.67-1.03-.7.08-.69.08-.69 1.15.08 1.75 1.18 1.75 1.18 1.02 1.74 2.67 1.24 3.32.95.1-.74.4-1.25.73-1.53-2.54-.29-5.21-1.27-5.21-5.64 0-1.25.44-2.27 1.17-3.07-.12-.29-.51-1.45.11-3.02 0 0 .96-.31 3.14 1.17a10.9 10.9 0 0 1 5.72 0c2.18-1.48 3.14-1.17 3.14-1.17.62 1.57.23 2.73.11 3.02a4.43 4.43 0 0 1 1.17 3.07c0 4.38-2.68 5.35-5.23 5.64.41.35.78 1.04.78 2.12v3.05c0 .31.21.67.79.56A11.4 11.4 0 0 0 12 .9Z"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  pen: '<path d="M12 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-6M17 3a2.5 2.5 0 0 1 4 3L12 15l-4 1 1-4Z"/>',
  folder: '<path d="M2 7V5a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM2 10h20"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  out: '<path d="M5 19 19 5M6 5h13v13"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chat: '<path fill="currentColor" stroke="none" d="M12 2C5.8 2 1.5 6.1 1.5 11.2c0 2.8 1.2 5 3.2 6.7l-1.1 4.2L9 20q1 .3 3 .3c6.1 0 10.5-4 10.5-9.1S18.2 2 12 2Z"/><path d="M7.4 11.5h.1m4.45 0h.1m4.45 0h.1" stroke="white" stroke-width="2.6"/>',
  photo: '<rect x="2" y="3" width="20" height="18" rx="4" fill="currentColor" stroke="none"/><circle fill="white" stroke="none" cx="8" cy="8.5" r="2"/><path fill="white" stroke="none" d="m4 18 5-5 2.5 2.5 5-6 4 5V18Z"/>',
  play: '<rect x="1" y="4" width="22" height="16" rx="4" fill="currentColor" stroke="none"/><path d="M10 9v6l5-3Z" fill="white" stroke="white"/>',
  bot: '<rect x="3" y="6" width="18" height="15" rx="5" fill="currentColor"/><path d="M12 6V2m-1 0h2M1 12v3m22-3v3"/><path stroke="white" stroke-width="2.5" d="M8.5 12v2m7-2v2"/>',
  globe: '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c-6 5-6 14 0 19 6-5 6-14 0-19Z"/>',
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 20V12L3 7m18 0-9 5"/>',
  cloud: '<path d="M7 19a5 5 0 0 1-1-10 7 7 0 0 1 13 1 4.6 4.6 0 0 1-1 9Z"/>',
  panel: '<rect x="2" y="3" width="20" height="18" rx="3"/><path d="M2 9h20M9 9v12"/>'
}
export const icon = key => '<svg class="icon '+key+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+paths[key]+'</svg>'
