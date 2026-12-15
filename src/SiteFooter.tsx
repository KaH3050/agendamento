/** The KYNEX K, drawn from the studio's logo: two blue pieces and one orange. */
function KynexMark() {
  return (
    <svg className="site-footer__mark" viewBox="11 10 389 247" aria-hidden="true">
      <defs>
        <linearGradient
          id="kynex-blue"
          gradientUnits="userSpaceOnUse"
          x1="260"
          y1="10"
          x2="120"
          y2="256"
        >
          <stop offset="0" stopColor="#00c4fe" />
          <stop offset="1" stopColor="#078ef2" />
        </linearGradient>
        <linearGradient
          id="kynex-orange"
          gradientUnits="userSpaceOnUse"
          x1="177"
          y1="150"
          x2="382"
          y2="256"
        >
          <stop offset="0" stopColor="#fe6e2e" />
          <stop offset="1" stopColor="#ff9536" />
        </linearGradient>
      </defs>
      <path
        fill="url(#kynex-blue)"
        d="M94.06 10.19 L92.94 10.56 L57.94 41.31 L20.19 75.44 L16.44 79.56 L13.44 84.94 L11.69 90.06 L11.06 93.94 L10.94 215.94 L11.31 216.56 L12.06 216.31 L13.31 213.56 L19.44 205.06 L31.44 191.31 L62.19 161.19 L85.31 139.31 L88.19 135.81 L91.56 130.19 L93.56 124.56 L94.44 119.56 L94.56 14.81 L94.44 10.69Z"
      />
      <path
        fill="url(#kynex-blue)"
        d="M399.81 12.94 L399.19 12.56 L278.56 12.69 L271.19 14.06 L263.06 17.06 L259.19 19.19 L222.81 50.19 L163.31 102.19 L109.56 150.19 L72.31 184.94 L49.19 207.81 L31.56 227.56 L17.31 246.81 L12.19 255.06 L12.06 255.94 L35.81 237.69 L140.69 153.31 L166.31 133.31 L176.44 128.31 L185.31 125.94 L191.69 125.31 L248.31 125.44 L254.19 124.69 L259.94 122.81 L264.31 120.69 L267.94 118.44 L393.19 17.94 L399.44 13.94Z"
      />
      <path
        fill="url(#kynex-orange)"
        d="M176.69 155.69 L177.06 156.69 L187.31 166.06 L267.31 245.94 L271.56 249.44 L276.94 252.69 L285.69 255.69 L291.81 256.44 L381.44 256.31 L381.19 255.44 L376.81 253.06 L369.94 247.94 L268.06 158.06 L262.31 154.31 L255.31 151.69 L249.81 150.69 L189.94 150.69 L182.94 152.31 L177.31 154.94Z"
      />
    </svg>
  )
}

/** Credits the studio that built the system. The business shown is fictional. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p className="site-footer__brand">
        <KynexMark />
        <span>KYNEX</span>
      </p>
      <p className="site-footer__text">
        Sistema de agendamento feito pela KYNEX, estúdio independente de sites.
      </p>
    </footer>
  )
}
