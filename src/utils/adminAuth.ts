export const ADMIN_EMAILS = [
  'qudretqurbanli02@gmail.com',
  'gudretgurbanli@gmail.com',
] as const

export const ADMIN_EMAIL = ADMIN_EMAILS[0]

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false
  return ADMIN_EMAILS.includes(
    email.trim().toLowerCase() as (typeof ADMIN_EMAILS)[number],
  )
}

export function isAdminUser(
  user: { email?: string; isGuest?: boolean } | null | undefined,
): boolean {
  if (!user || user.isGuest || !user.email) return false
  return isAdminEmail(user.email)
}
