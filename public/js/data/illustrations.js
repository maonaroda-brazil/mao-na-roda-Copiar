// Ilustrações dos quadrinhos (mesmo desenho do protótipo aprovado).
const Y='#FFC83D',G='#159957',B='#2675DF',R_='#E8643C',S_='#fff';
const P=function(b){return '<svg viewBox="0 0 120 90" fill="none" stroke="#1B2433" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" focusable="false">'+b+'</svg>'};
const LAP='<rect x="26" y="18" width="68" height="44" rx="5" fill="'+B+'"/><path d="M12 72h96"/>';
export const ILL={
construcao:P('<rect x="14" y="52" width="40" height="18" rx="3" fill="'+R_+'"/><rect x="58" y="52" width="40" height="18" rx="3" fill="'+R_+'"/><rect x="36" y="32" width="40" height="18" rx="3" fill="'+R_+'"/><path d="M84 14l18 18-8 8-18-18z" fill="'+B+'"/>'),
limpeza:P('<path d="M36 42h44l-5 34H41z" fill="'+B+'"/><path d="M42 42a16 16 0 0 1 32 0"/><path d="M94 14l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="'+Y+'"/>'),
jardinagem:P('<path d="M42 62h36l-4 22H46z" fill="'+R_+'"/><path d="M60 62V34"/><path d="M60 50C46 50 40 42 40 32c12 0 20 6 20 18z" fill="'+G+'"/><path d="M60 44c12 0 18-6 18-16-10 0-18 5-18 16z" fill="'+G+'"/>'),
cuidados:P('<path d="M60 78C28 56 24 36 38 26c9-6 18-2 22 6 4-8 13-12 22-6 14 10 10 30-22 52z" fill="'+R_+'"/>'),
transporte:P('<rect x="10" y="26" width="58" height="42" rx="4" fill="'+Y+'"/><path d="M68 40h20l14 16v12H68z" fill="'+G+'"/><circle cx="32" cy="72" r="9" fill="'+S_+'"/><circle cx="88" cy="72" r="9" fill="'+S_+'"/>'),
cozinha:P('<rect x="28" y="42" width="64" height="34" rx="9" fill="'+R_+'"/><path d="M20 52h8M92 52h8"/><path d="M46 32c-6-6 6-10 0-18M62 32c-6-6 6-10 0-18M78 32c-6-6 6-10 0-18"/>'),
beleza:P('<circle cx="40" cy="68" r="10" fill="'+Y+'"/><circle cx="80" cy="68" r="10" fill="'+Y+'"/><path d="M46 60L82 14M74 60L38 14"/>'),
tecnologia:P(LAP),
gerais:P('<rect x="55" y="34" width="12" height="48" rx="4" fill="'+Y+'"/><rect x="34" y="16" width="52" height="20" rx="5" fill="'+B+'"/>'),
rural:P('<circle cx="84" cy="26" r="14" fill="'+Y+'"/><path d="M8 78c18-24 38-24 54 0z" fill="'+G+'"/><path d="M50 78c16-20 40-20 62 0z" fill="'+G+'"/>'),
outros:P('<circle cx="60" cy="45" r="30" fill="'+Y+'"/><path d="M60 28v34M43 45h34"/>'),
t0:P('<rect x="26" y="18" width="68" height="58" rx="8" fill="'+S_+'"/><rect x="26" y="18" width="68" height="18" rx="8" fill="'+Y+'"/><path d="M44 10v14M76 10v14M48 56l8 8 16-16"/>'),
t1:P('<path d="M42 10h36c0 20-12 26-12 35s12 15 12 35H42c0-20 12-26 12-35S42 30 42 10z" fill="'+Y+'"/>'),
t2:P(LAP),
t3:P('<rect x="22" y="30" width="76" height="46" rx="8" fill="'+G+'"/><path d="M46 30v-8h28v8M22 52h76"/>'),
pessoa:P('<circle cx="60" cy="30" r="16" fill="'+Y+'"/><path d="M26 82c0-20 14-30 34-30s34 10 34 30z" fill="'+G+'"/>'),
anuncio:P('<rect x="30" y="12" width="60" height="68" rx="8" fill="'+S_+'"/><path d="M42 34h36M42 48h36M42 62h22"/><circle cx="84" cy="70" r="12" fill="'+Y+'"/>')};
