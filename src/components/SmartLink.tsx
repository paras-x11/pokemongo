import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { ResolvedLink } from '@/lib/links'

/** A link to somewhere inside the store (no page reload) or to another website (new tab). */
export function SmartLink({
  link,
  newTab = false,
  className,
  children,
  onClick,
  ...rest
}: {
  link: ResolvedLink
  newTab?: boolean
  className?: string
  children: ReactNode
  onClick?: () => void
} & Pick<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'aria-label' | 'title' | 'aria-current'>) {
  if (link.external) {
    const isWeb = link.href.startsWith('https:')
    return (
      <a
        href={link.href}
        target={isWeb || newTab ? '_blank' : undefined}
        rel="noopener noreferrer"
        className={className}
        onClick={onClick}
        {...rest}
      >
        {children}
      </a>
    )
  }
  return (
    <Link to={link.href} className={className} onClick={onClick} {...rest}>
      {children}
    </Link>
  )
}
