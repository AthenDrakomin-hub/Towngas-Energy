"use client";

/** Inline SVG business icons — no external image dependency */

type IconProps = { className?: string };

export function SolarIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="4" fill="#00a650" opacity="0.15" />
      <circle cx="12" cy="12" r="2.5" fill="#00a650" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <line
          key={a}
          x1={12 + 5.5 * Math.cos((a * Math.PI) / 180)}
          y1={12 + 5.5 * Math.sin((a * Math.PI) / 180)}
          x2={12 + 8 * Math.cos((a * Math.PI) / 180)}
          y2={12 + 8 * Math.sin((a * Math.PI) / 180)}
          stroke="#00a650"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      ))}
      <path d="M4 20h16M6 18h12" stroke="#0d9488" strokeWidth="1.5" strokeLinecap="round" opacity="0.4" />
    </svg>
  );
}

export function BatteryIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="7" width="14" height="10" rx="2" stroke="#00a650" strokeWidth="1.8" fill="#00a65010" />
      <rect x="19" y="10" width="2" height="4" rx="0.5" fill="#00a650" opacity="0.5" />
      <path d="M11 9.5L9 13h2l-1 3.5L12 12h-2l1-2.5Z" fill="#00a650" />
      <rect x="6" y="9.5" width="2" height="5" rx="0.5" fill="#00a650" opacity="0.3" />
      <rect x="9" y="9.5" width="2" height="5" rx="0.5" fill="#00a650" opacity="0.5" />
    </svg>
  );
}

export function ChargeIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="8" width="10" height="12" rx="2" stroke="#00a650" strokeWidth="1.8" fill="#00a65010" />
      <circle cx="6" cy="18" r="1.2" fill="#00a650" />
      <circle cx="10" cy="18" r="1.2" fill="#00a650" />
      <path d="M13 12h4a2 2 0 012 2v4a2 2 0 01-2 2h-4a2 2 0 01-2-2v-4a2 2 0 012-2Z" stroke="#0d9488" strokeWidth="1.5" fill="#0d948815" />
      <path d="M15 13v4M13 15h4" stroke="#0d9488" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M8 4l-1.5 4h3L8 4Z" fill="#00a650" opacity="0.6" />
    </svg>
  );
}

export function MultiEnergyIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="3" fill="#00a650" opacity="0.2" />
      <circle cx="12" cy="12" r="1.5" fill="#00a650" />
      <path d="M12 5v3M12 16v3M5 12h3M16 12h3" stroke="#00a650" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
      <path d="M7.5 7.5l2 2M14.5 14.5l2 2M7.5 16.5l2-2M14.5 9.5l2-2" stroke="#0d9488" strokeWidth="1.2" strokeLinecap="round" opacity="0.4" />
      <rect x="3" y="3" width="18" height="18" rx="4" stroke="#00a650" strokeWidth="1.5" fill="none" opacity="0.3" />
    </svg>
  );
}

export function EfficiencyIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 18l4-6 4 3 4-7 4 5" stroke="#00a650" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M4 18l4-6 4 3 4-7 4 5" stroke="#0d9488" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.3" transform="translate(0,-1)" />
      <rect x="3" y="3" width="18" height="18" rx="4" stroke="#00a650" strokeWidth="1.5" fill="none" opacity="0.2" />
      <circle cx="18" cy="6" r="2" fill="#f5a623" opacity="0.6" />
    </svg>
  );
}

export function CarbonIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 3C7 7 4 11 4 15a8 8 0 0016 0c0-4-3-8-8-12Z" stroke="#00a650" strokeWidth="1.8" fill="#00a65010" />
      <path d="M12 8c-2 2.5-3 4.5-3 6.5a3 3 0 006 0c0-2-1-4-3-6.5Z" fill="#00a650" opacity="0.3" />
      <path d="M9 15c0-1.5.5-3 1.5-4.5M15 15c0-1.5-.5-3-1.5-4.5" stroke="white" strokeWidth="1" strokeLinecap="round" opacity="0.6" />
    </svg>
  );
}

export function GasIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M8 3h8a2 2 0 012 2v14a2 2 0 01-2 2H8a2 2 0 01-2-2V5a2 2 0 012-2Z" stroke="#f59e0b" strokeWidth="1.8" fill="#f59e0b10" />
      <path d="M6 7h12M6 17h12" stroke="#f59e0b" strokeWidth="1" opacity="0.4" />
      <path d="M12 8c1.5 2 2.5 3.5 2.5 5a2.5 2.5 0 11-5 0c0-1.5 1-3 2.5-5Z" fill="#f59e0b" opacity="0.6" />
      <circle cx="12" cy="14" r="1" fill="white" opacity="0.5" />
    </svg>
  );
}

export function GlobeIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="8" stroke="#00a650" strokeWidth="1.8" fill="#00a65010" />
      <ellipse cx="12" cy="12" rx="3.5" ry="8" stroke="#00a650" strokeWidth="1" opacity="0.4" />
      <path d="M4 12h16M6 8h12M6 16h12" stroke="#00a650" strokeWidth="0.8" opacity="0.3" />
      <path d="M8 19c1-2 2-3 4-3s3 1 4 3" stroke="#0d9488" strokeWidth="1.2" fill="none" opacity="0.5" />
    </svg>
  );
}

export function PeopleIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="9" cy="8" r="3" stroke="#00a650" strokeWidth="1.8" fill="#00a65015" />
      <path d="M4 19c0-3 2-5 5-5s5 2 5 5" stroke="#00a650" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <circle cx="16" cy="9" r="2.5" stroke="#0d9488" strokeWidth="1.5" fill="#0d948815" opacity="0.7" />
      <path d="M13 18c0-2.5 1.5-4 3-4s3 1.5 3 4" stroke="#0d9488" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}

export function ShieldIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 3l7 3.5v5c0 4-3 7-7 8.5-4-1.5-7-4.5-7-8.5v-5L12 3Z" stroke="#00a650" strokeWidth="1.8" fill="#00a65010" />
      <path d="M9 12l2 2 4-4" stroke="#00a650" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PlatformIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="4" width="18" height="12" rx="2" stroke="#00a650" strokeWidth="1.8" fill="#00a65010" />
      <path d="M7 8h4M7 11h6" stroke="#00a650" strokeWidth="1.2" strokeLinecap="round" opacity="0.5" />
      <circle cx="16" cy="9.5" r="2" stroke="#0d9488" strokeWidth="1.2" fill="#0d948815" />
      <path d="M8 16v3M12 16v3M16 16v3" stroke="#00a650" strokeWidth="1.5" strokeLinecap="round" opacity="0.4" />
      <rect x="6" y="19" width="12" height="2" rx="1" fill="#00a650" opacity="0.2" />
    </svg>
  );
}
