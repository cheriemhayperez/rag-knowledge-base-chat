export function SparkleIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 1.8l1.7 5.2 5.3 1.7-5.3 1.7L12 15.6l-1.7-5.2L5 8.7l5.3-1.7L12 1.8z" />
      <path d="M19.2 12.4l.95 2.9 2.95.95-2.95.95-.95 2.9-.95-2.9-2.95-.95 2.95-.95.95-2.9z" />
      <path d="M5.2 14.2l.85 2.55 2.55.85-2.55.85L5.2 21l-.85-2.55-2.55-.85 2.55-.85.85-2.55z" />
    </svg>
  );
}

export function BrainLogo({
  size = 32,
  stroke = "currentColor",
}: {
  size?: number;
  stroke?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9.5 2.5a3.5 3.5 0 0 0-3.4 4.2A3.5 3.5 0 0 0 4 9.8c0 1.3.6 2.4 1.5 3.1V17a3 3 0 0 0 3 3h1.2" />
      <path d="M14.5 2.5a3.5 3.5 0 0 1 3.4 4.2A3.5 3.5 0 0 1 20 9.8c0 1.3-.6 2.4-1.5 3.1V17a3 3 0 0 1-3 3H14.3" />
      <path d="M12 2.5v17.5" />
      <path d="M9.5 8.5h2M12.5 11.5h2M9.5 14.5h2" />
    </svg>
  );
}

export function BrainAvatar() {
  return (
    <svg width="32" height="32" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <circle cx="18" cy="18" r="18" fill="var(--primary-soft)" />
      <g
        transform="translate(6 6)"
        stroke="var(--primary)"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <path d="M9.5 2.5a3.5 3.5 0 0 0-3.4 4.2A3.5 3.5 0 0 0 4 9.8c0 1.3.6 2.4 1.5 3.1V17a3 3 0 0 0 3 3h1.2" />
        <path d="M14.5 2.5a3.5 3.5 0 0 1 3.4 4.2A3.5 3.5 0 0 1 20 9.8c0 1.3-.6 2.4-1.5 3.1V17a3 3 0 0 1-3 3H14.3" />
        <path d="M12 2.5v17.5" />
        <path d="M9.5 8.5h2M12.5 11.5h2M9.5 14.5h2" />
      </g>
    </svg>
  );
}

export function PaperclipIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21.44 11.05l-8.49 8.49a5.25 5.25 0 0 1-7.42-7.42l8.84-8.84a3.5 3.5 0 0 1 4.95 4.95l-8.84 8.84a1.75 1.75 0 1 1-2.47-2.47l7.78-7.78" />
    </svg>
  );
}

export function SendIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 2L11 13" />
      <path d="M22 2l-7 20-4-9-9-4 20-7z" />
    </svg>
  );
}

export function DocIcon({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M20 6L9 17l-5-5"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function UserAvatarIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5.2 19.2c1.7-3.4 4-4.9 6.8-4.9s5.1 1.5 6.8 4.9" />
    </svg>
  );
}

export function PdfFileIcon({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 40"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 4c0-1.1.9-2 2-2h14l8 8v26c0 1.1-.9 2-2 2H6c-1.1 0-2-.9-2-2V4z"
        fill="#E53935"
      />
      <path d="M20 2v6c0 1.1.9 2 2 2h6L20 2z" fill="#B71C1C" />
      <text
        x="16"
        y="28"
        textAnchor="middle"
        fill="#fff"
        fontSize="9"
        fontWeight="700"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        letterSpacing="0.6"
      >
        PDF
      </text>
    </svg>
  );
}

type StrokeIconProps = {
  size?: number;
  className?: string;
};

const strokeIconDefaults = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true as const,
};

export function MenuIcon({ size = 20, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export function CloseIcon({ size = 18, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function ChevronIcon({
  direction = "right",
  size = 18,
  className,
}: StrokeIconProps & { direction?: "left" | "right" | "down" | "up" }) {
  const pathByDirection = {
    left: "M15 6l-6 6 6 6",
    right: "M9 6l6 6-6 6",
    down: "M6 9l6 6 6-6",
    up: "M6 15l6-6 6 6",
  } as const;

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
      strokeWidth={direction === "down" || direction === "up" ? 2 : 1.8}
    >
      <path d={pathByDirection[direction]} />
    </svg>
  );
}

export function UploadIcon({ size = 22, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
    >
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M20 16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2" />
    </svg>
  );
}

export function DocumentsNavIcon({ size = 18, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
    >
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  );
}

export function ChatNavIcon({ size = 18, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
    >
      <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
    </svg>
  );
}

export function SettingsNavIcon({ size = 18, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

export function TeamNavIcon({ size = 18, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function CircleCheckIcon({ size = 28, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
      strokeWidth={1.9}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.6 2.6L16.5 9.5" />
    </svg>
  );
}

export function ClockIcon({ size = 28, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
      strokeWidth={1.9}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}

export function BanIcon({ size = 28, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
      strokeWidth={1.9}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M7.2 7.2l9.6 9.6" />
    </svg>
  );
}

export function UserXIcon({ size = 28, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
      strokeWidth={1.9}
    >
      <circle cx="12" cy="8" r="3.2" />
      <path d="M6.2 19c.7-2.8 3-4.4 5.8-4.4" />
      <path d="M16.2 14.8l4 4M20.2 14.8l-4 4" />
    </svg>
  );
}

export function BuildingIcon({ size = 28, className }: StrokeIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...strokeIconDefaults}
      strokeWidth={1.9}
    >
      <path d="M4 20V6.5A1.5 1.5 0 0 1 5.5 5h9A1.5 1.5 0 0 1 16 6.5V20" />
      <path d="M16 10h3.5A1.5 1.5 0 0 1 21 11.5V20" />
      <path d="M8 9h2M8 13h2M8 17h2M4 20h16" />
    </svg>
  );
}
