import Image from 'next/image'

export function GabonFlag({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 3 2" aria-hidden>
      <rect width="3" height="0.67" fill="#009E60" />
      <rect y="0.66" width="3" height="0.67" fill="#FCD116" />
      <rect y="1.33" width="3" height="0.67" fill="#3A75C4" />
    </svg>
  )
}

export function MinistryLogo({
  className = 'h-[72px] w-auto max-w-full object-contain [@media(max-height:640px)]:h-16',
}: { className?: string }) {
  return (
    <Image
      src="/ministry-logo.png"
      alt="Ministère de l’Environnement et du Climat"
      width={168}
      height={145}
      className={className}
      priority
    />
  )
}
