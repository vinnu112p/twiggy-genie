const ink = '#31251c'
export function Genie() {
  return (
    <svg
      className="genie"
      aria-hidden="true"
      viewBox="0 0 254 169"
      fill="none"
      stroke={ink}
      strokeWidth="3.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <ellipse cx="126" cy="154" rx="61" ry="5" fill="#f1dac5" stroke="none" />
      <path d="M130 85 180 9q3-5 7-2t1 7l-53 74M145 86l64-59q4-4 7 0t-2 7l-65 55" fill="#ffad43" />
      <path d="M91 146q-32-14-34-56h139q-6 45-39 57" fill="#bf3213" />
      <path d="M94 139v9q30 8 64 0v-10" fill="#ef4b26" />
      <path d="M53 81q31-15 70-13t75 10v13H53Z" fill="#542d1a" />
      <path d="M66 77C48 58 64 51 73 60c-6-23 18-21 22-4 14-9 20 11 7 22z" fill="#7da74f" />
      <path d="M88 79 74 58" />
      <path d="M138 76c-7-34 20-45 40-32 14 9 14 26 5 39" fill="#fffae7" />
      <path d="M152 77a14 14 0 1 1 23 0" fill="#ffb520" />
      <path d="M78 80c4-16 15-22 25-20 1-19 30-26 39-5 12 1 20 10 17 25" fill="#ffc557" />
      <path d="M89 79q6-17 22-11 0-18 13-18t14 19m-39 10q7-13 19-2-2-20 7-19t4 19m12-15q10 5 9 14" />
      <path d="M53 82q42 3 145-1-7 64-72 64T53 82" fill="#e94b25" />
      <path d="M55 85q4 43 62 55-48-21-45-55" fill="#ff693c" stroke="none" />
      <path d="M53 76q65 3 145 0c8 0 7 11 0 11q-74 5-145 0c-8 0-8-11 0-11Z" fill="#ff7546" />
      <ellipse cx="99" cy="107" rx="4.1" ry="8.1" fill={ink} stroke="none" />
      <ellipse cx="147" cy="107" rx="4.1" ry="8.1" fill={ink} stroke="none" />
      <path d="M109 113q13 16 28-1" strokeWidth="4" />
      <path d="M81 114l3-3m4 4 3-3m64 0 3-3m4 4 3-3" stroke="#ffc578" strokeWidth="3" />
      <path
        className="steam"
        d="M102 36c-13-12 11-14 1-27m21 24c-9-10 11-15 3-26"
        stroke="#ee562d"
        strokeWidth="4.7"
      />
      <path
        d="M39 28q1 15 13 17-12 2-13 15-2-14-14-15 13-2 14-17ZM221 87q2 15 13 16-11 2-13 15-3-13-13-15 12-2 13-16Z"
        fill="#ffc54f"
        strokeWidth="2.6"
      />
      <path d="m21 85 11 1m-6 14 8-5m182-33 10-7M54 118l-10 9" stroke="#e94b25" strokeWidth="4" />
    </svg>
  )
}

export function Sketch({ kind }: { kind: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 88 70"
      fill="none"
      stroke={ink}
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === 0 ? (
        <g>
          <path
            d="M54 19C75 24 59 49 40 54 19 60 7 46 10 42c17 7 25-3 29-13q4-12 15-10Z"
            fill="#f34b29"
          />
          <path d="M42 34Q40 42 30 46" stroke="#ffb568" strokeWidth="3" />
          <path d="M45 21q4-7 13-5 5-9 13-9 5 1 1 5-7 1-9 8 6 6 0 11l-5-5-6 2-1-5Z" fill="#6e9c47" />
          <path d="m24 17 5 7m-15 4 9 1m44 16 8-4m-9 11 7 3" />
        </g>
      ) : kind === 1 ? (
        <g>
          <ellipse cx="46" cy="54" rx="28" ry="6" stroke="none" fill="#dca849" />
          <path d="M16 38v11c0 11 49 13 49-1V37" fill="#efa128" />
          <ellipse cx="40.5" cy="38" rx="24.5" ry="10" fill="#ffd666" />
          <path d="M26 47v6m7-4v6m8-5v6m8-7v6m8-8v5" />
          <g transform="rotate(-18 49 26)">
            <circle cx="48" cy="27" r="21" fill="#f0a82d" />
            <circle cx="45" cy="25" r="20" fill="#ffda5c" />
            <path d="M38 16h15m-15 5h15m-13-5q10 0 9 6t-10 5l11 9" strokeWidth="3" />
          </g>
          <path d="M13 8v12M7 14h12m55 21v10m-5-5h10" />
        </g>
      ) : (
        <g transform="rotate(12 44 36)">
          <path d="M43 15V6h12v9M68 20l5-6 5 5-6 6" fill="#fda944" />
          <path d="M42 6h14" strokeWidth="5" />
          <circle cx="49" cy="38" r="24" fill="#86b797" />
          <circle cx="49" cy="38" r="19" fill="#fffcef" />
          <path d="M49 23v15l10-6" strokeWidth="3.2" />
          <circle cx="49" cy="38" r="2" fill="#ee512d" />
          <path d="M6 33h13m-7-8h9M4 42h14m-5 8h9m14-11h1m25 0h1M49 51v1" />
        </g>
      )}
    </svg>
  )
}

export function Empty() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 160 130"
      width="144"
      stroke="#805d44"
      strokeWidth="2.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
    >
      <ellipse cx="81" cy="116" rx="54" ry="5" fill="#f4e8d8" stroke="none" />
      <g transform="rotate(-7 80 76)">
        <path d="m53 44-14 63 16 5 65-1-6-67Z" fill="#edc493" />
        <path d="m53 44 4 68h64l-9-68z" fill="#ffe5bf" />
        <path d="M62 46q0-26 14-26t16 24M74 48q-1-24 12-24t14 24" />
        <path d="M74 71v4m25-4v4m-19 8q7 6 14 0" strokeWidth="3.4" />
        <path d="M65 79h5m34-1h4" stroke="#ef9568" strokeWidth="4" />
        <path d="M53 44l-5 54-9 9m9-9 8 13m11-7h44" strokeWidth="1.6" />
      </g>
      <path
        d="M27 39v13m-6-7h12m99 18v12m-6-6h12m-21-39 6-8m2 15 9-2"
        stroke="#d99359"
        strokeWidth="3"
      />
    </svg>
  )
}
