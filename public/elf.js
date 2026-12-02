// O elfo da família. pose: "stand" | "wave" | "list" | "thumbs"
export function elfSvg({ pose = "stand", gold = false, cls = "" } = {}) {
  const hat = gold ? "#C9A227" : "#9B2C2C";
  const rightArm = {
    stand: `<path d="M88 112 L100 135" class="limb"/>`,
    wave: `<g class="elf-wave"><path d="M88 112 L104 92" class="limb"/><circle cx="106" cy="88" r="6" fill="#F2C9A5"/></g>`,
    list: `<path d="M88 112 L98 124" class="limb"/>`,
    thumbs: `<g class="elf-wave"><path d="M88 112 L104 96" class="limb"/><circle cx="106" cy="92" r="6" fill="#F2C9A5"/><rect x="104" y="80" width="5" height="10" rx="2.5" fill="#F2C9A5"/></g>`,
  }[pose];
  const leftArm = pose === "list" ? `<path d="M42 112 L34 124" class="limb"/>` : `<path d="M42 112 L30 135" class="limb"/>`;
  const scroll = pose === "list"
    ? `<g><rect x="30" y="112" width="70" height="44" rx="3" fill="#fff" stroke="#E4DCCB"/>
       <path d="M38 122 h40 M38 130 h50 M38 138 h34 M38 146 h44" stroke="#C9B590" stroke-width="2.5" stroke-linecap="round"/></g>`
    : "";
  return `<svg class="elf ${cls}" viewBox="0 0 130 170" aria-hidden="true"><g class="elf-bob">
  <path d="M40 60 L65 8 L92 60 Z" fill="${hat}"/><circle cx="65" cy="8" r="7" fill="#F6F1E7" stroke="#C9B590"/>
  <rect x="36" y="56" width="58" height="10" rx="5" fill="#F6F1E7"/>
  <path d="M38 80 L22 70 L40 92Z M92 80 L108 70 L90 92Z" fill="#F2C9A5"/>
  <circle cx="65" cy="84" r="25" fill="#F2C9A5"/>
  <g class="elf-eyes"><circle cx="56" cy="82" r="3" fill="#1F3A2E"/><circle cx="74" cy="82" r="3" fill="#1F3A2E"/></g>
  <circle cx="50" cy="92" r="4" fill="#E9A28A"/><circle cx="80" cy="92" r="4" fill="#E9A28A"/>
  <path d="M57 95 Q65 102 73 95" stroke="#1F3A2E" stroke-width="2" fill="none" stroke-linecap="round"/>
  <path d="M42 108 L88 108 L96 150 L34 150 Z" fill="#1F3A2E"/>
  <rect x="38" y="126" width="54" height="6" fill="#C9A227"/>
  ${leftArm}${rightArm}${scroll}
  <rect x="44" y="150" width="14" height="14" fill="#9B2C2C"/><rect x="72" y="150" width="14" height="14" fill="#9B2C2C"/>
  <path d="M40 164 h22 v-4 h-12 Z M70 164 h22 l4 -6 h-12Z" fill="#1F3A2E"/>
</g></svg>`;
}

export function giftSvg() {
  return `<svg class="gift" viewBox="0 0 100 100" aria-hidden="true">
  <rect x="12" y="44" width="76" height="52" fill="#9B2C2C"/><rect x="45" y="44" width="10" height="52" fill="#C9A227"/>
  <g class="gift-lid"><rect x="6" y="30" width="88" height="16" fill="#B23A3A"/><rect x="45" y="30" width="10" height="16" fill="#C9A227"/>
  <path d="M50 30 C35 10 25 25 50 30 C75 10 65 25 50 30Z" fill="none" stroke="#C9A227" stroke-width="5"/></g></svg>`;
}

export function confetti(container, x, y, n = 36) {
  const colors = ["#9B2C2C", "#C9A227", "#1F3A2E", "#DCE5DD"];
  for (let i = 0; i < n; i++) {
    const d = document.createElement("div");
    d.className = "confetti";
    d.style.background = colors[i % 4];
    d.style.left = x + "px";
    d.style.top = y + "px";
    container.appendChild(d);
    const dx = (Math.random() - 0.5) * 320, dy = -120 - Math.random() * 260;
    d.animate(
      [{ transform: "translate(0,0) rotate(0)", opacity: 1 },
       { transform: `translate(${dx}px,${dy}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }],
      { duration: 1400 + Math.random() * 700, easing: "cubic-bezier(.2,.8,.4,1)", fill: "forwards" }
    ).onfinish = () => d.remove();
  }
}
