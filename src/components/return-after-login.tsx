'use client'

import { useEffect } from 'react'
import { checkAuthStatusAction } from '@/app/actions/auth/check-auth-status'

export function ReturnAfterLogin() {
  useEffect(() => {
    const returnTo = sessionStorage.getItem('crackd-return-to')
    if (!returnTo) return

    checkAuthStatusAction().then((auth) => {
      if (!auth.isAuthenticated || auth.isAnonymous) return
      sessionStorage.removeItem('crackd-return-to')
      try {
        const target = new URL(returnTo)
        if (target.origin === window.location.origin && target.href !== window.location.href) {
          window.location.replace(target.href)
        }
      } catch {
        sessionStorage.removeItem('crackd-return-to')
      }
    })
  }, [])

  return null
}
