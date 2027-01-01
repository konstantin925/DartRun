const icons = {
 returns:'M3 7 12 3l9 4-9 5-9-5Zm0 0v10l9 4 9-4V7m-9 5v9m-5-7h10m-2-2 2 2-2 2m-6 2H9m0 0-2-2m2 2-2 2',
 cart:'M2 3h3l3 12h11l3-9H6M11 20a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0ZM20 20a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
 plus:'M12 4v16M4 12h16',
 package:'M3 7 12 2l9 5v10l-9 5-9-5Zm0 0 9 5 9-5M12 12v10M7.5 4.5l9 5v4',
 route:'M8 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm8 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0ZM8 6h10a3 3 0 0 1 0 6H6a3 3 0 0 0 0 6h10',
 pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14m0 3h.01',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5M12 7.5v.2',
 play:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM10 8l6 4-6 4Z',
 store:'M4 11v10h16V11M9 21v-7h6v7M2 9l2-6h16l2 6a3.3 3.3 0 0 1-6.65 0 3.35 3.35 0 0 1-6.7 0A3.3 3.3 0 0 1 2 9ZM8.65 9l.6-6M15.35 9l-.6-6',
 check:'M4 12l5 5 11-11',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
 x:'M6 6l12 12M18 6 6 18',
 edit:'M4 16 17 3l4 4L8 20l-5 1Zm10-10 4 4',
 driver:'M5 21v-2q0-5 7-5t7 5v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z'
};
function icon(name,size=20){
 return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'
}

// The Vercel build serves static pages. Only the connected pilot issues pairing codes.
const staticPilot=globalThis.location?.hostname?.endsWith('.vercel.app')===true;
