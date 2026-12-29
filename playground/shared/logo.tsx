import { useId } from 'react'

export function BrandLogo({ size = 22, className }: { size?: number; className?: string }) {
  const maskId = useId()
  return <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <defs>
      <mask id={maskId}>
        <rect x="0" y="0" width="24" height="24" fill="white" />
        <circle cx="8.15" cy="7.65" r="1.35" fill="black" />
        <path d="M8.15 11.35v5.1" stroke="black" strokeWidth="2.15" strokeLinecap="round" />
        <path
          d="M14.95 7.25v9.15M12.2 13.75l2.75 2.75 2.75-2.75"
          stroke="black"
          strokeWidth="2.05"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </mask>
    </defs>
    <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="currentColor" mask={`url(#${maskId})`} />
  </svg>
}
