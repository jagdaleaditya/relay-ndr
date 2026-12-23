export function Van() {
  return (
    <svg viewBox="0 0 310 190" className="van" aria-hidden>
      <defs>
        <linearGradient id="box" x2="0.4" y2="1">
          <stop stopColor="#fdfff9" />
          <stop offset="1" stopColor="#b6e9d8" />
        </linearGradient>
        <linearGradient id="cab" x2=".2" y2="1">
          <stop stopColor="#82edbf" />
          <stop offset="1" stopColor="#32bc94" />
        </linearGradient>
        <pattern
          id="windows"
          width="12"
          height="12"
          patternUnits="userSpaceOnUse"
        >
          <rect width="5" height="6" rx="1" fill="#8edec4" opacity=".32" />
        </pattern>
      </defs>
      <g opacity=".44" fill="#248477">
        <path d="M7 165V104h18V78h26v25h20V52h15v-7h10v7h9v75h42v-55h36v38h24v-24h40v-26h23v-9h21v50h22v64z" />
        <path
          fill="url(#windows)"
          d="M28 83h18v53H28zM76 58h26v72H76zM252 72h36v63h-36z"
        />
      </g>
      <path
        d="M4 118C47 91 29 16 119 25S187 94 249 62"
        stroke="#b1eed4"
        strokeWidth="2"
        strokeDasharray="4 6"
        strokeLinecap="round"
        fill="none"
      />
      <circle
        cx="40"
        cy="67"
        r="5"
        stroke="#174d45"
        strokeWidth="2"
        fill="#f7e4a6"
      />
      <ellipse cx="249" cy="68" rx="19" ry="5" fill="#8bd8b4" opacity=".35" />
      <path
        d="M249 67s-22-22-22-36a22 22 0 1 1 44 0c0 14-22 36-22 36"
        fill="#ff9261"
      />
      <circle cx="249" cy="31" r="8" fill="#ffeedb" />
      <path d="M29 171L164 143l139 25-118 22z" fill="#072e2d" opacity=".6" />
      <g stroke="#0b4540" strokeWidth="1.7" strokeLinejoin="round">
        <path fill="#569f90" d="M61 68l57-23 103 18v82l-57 23z" />
        <path fill="url(#box)" d="M61 68l104 18v79L61 145z" />
        <path fill="#fff" d="M61 68l58-24 102 18-56 24z" />
        <path d="M70 140l87 16M71 76l86 16" stroke="#88c5b7" />
        <path fill="#103c3c" d="M60 143l113 20 100-30v23l-59 24-154-29z" />
        <path fill="url(#cab)" d="M169 100l46 7 18 35 1 34-65-12z" />
        <path fill="#279e84" d="M215 107l48-20 18 35v34l-47 20v-34z" />
        <path fill="#a3fbd4" d="M169 100l48-21 46 8-48 20z" />
        <path
          fill="#103d40"
          d="M177 108l33 6 12 24-45-7zM223 111l36-15 14 25-37 15z"
        />
        <path
          stroke="none"
          fill="#2a6062"
          d="M230 112l26-11-19 31zM182 112l23 4-23 11z"
        />
        <path d="M178 138l7 1M246 148l23-10m-23 15 23-10" />
        <path fill="#163d3a" d="M226 169l8 1 49-21v9l-49 20-8-2z" />
        <path fill="#ffdc8b" d="M235 153l8-3v9l-8 3zM274 137l7-3v8l-7 3z" />
        {[93, 193].map((x, i) => (
          <g key={x} transform={"translate(" + x + " " + (i ? 166 : 148) + ")"}>
            <ellipse rx="14" ry="17" cx="7" cy="-1" fill="#092826" />
            <ellipse rx="14" ry="17" fill="#153f40" />
            <ellipse rx="8" ry="10" fill="#c7e9da" />
            <ellipse rx="3" ry="4" fill="#4e9c8d" />
          </g>
        ))}
      </g>
      <g transform="matrix(1 .17 0 1 94 95)">
        <path fill="#007664" d="M0 0H23L38 15 23 30H8L23 15H14Z" />
        <circle cx="4" cy="24" r="5" fill="#ff834c" />
      </g>
      <path
        d="M17 132l30 5M34 145l15 2M94 18h10m-5-5v10M294 22h8m-4-4v8"
        stroke="#99eace"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
