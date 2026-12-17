interface PrayerHandsIconProps {
  size?: number;
  className?: string;
}

export function PrayerHandsIcon({ size = 22, className = '' }: PrayerHandsIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2.5v2" />
      <path d="M8.5 3.8l1 1.7" />
      <path d="M15.5 3.8l-1 1.7" />
      <path d="M12 7.5c-.9 0-1.6.7-1.9 1.6l-2 7.2c-.3.9-.8 1.6-1.6 2.1L4.5 19.8l2 3.2 4-2.2c1-.6 1.5-1.6 1.5-2.8V7.5z" />
      <path d="M12 7.5c.9 0 1.6.7 1.9 1.6l2 7.2c.3.9.8 1.6 1.6 2.1l2 1.4-2 3.2-4-2.2c-1-.6-1.5-1.6-1.5-2.8V7.5z" />
    </svg>
  );
}
