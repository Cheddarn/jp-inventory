/** The Jade Physio mark. `bare` leaves out the green tile, for use on brand green. */
export const Logo = ({ className, bare }: { className?: string; bare?: boolean }) => (
  <svg viewBox={bare ? "130 200 830 645" : "0 0 1026 1026"} className={className} role="img" aria-label="Jade Physio">
    {!bare && <rect width="1026" height="1026" rx="200" fill="#1b5c3d" />}
    <path d="M333 220H471V672C471 776 394 834 288 834C232 834 184 812 142 775L186 662C208 684 236 702 265 702C306 702 333 672 333 620Z" fill="#c6f5b1" />
    <path d="M505 214H772C886 214 949 302 949 400C949 512 868 587 750 587H648V797H505ZM648 329V474H736C780 474 805 446 805 402C805 358 780 329 736 329Z" fill="#b8903b" />
  </svg>
);
