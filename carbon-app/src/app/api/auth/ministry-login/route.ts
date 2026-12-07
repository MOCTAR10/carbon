import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { verifyPassword, createToken, PORTAL_COOKIE } from '@/lib/auth'
import { isMinistryRole } from '@/lib/ministry'
import { clientIp, rateLimit, resetRateLimit } from '@/lib/rate-limit'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''

    if (!email || !password) {
      return NextResponse.json({ error: 'Email et mot de passe requis' }, { status: 400 })
    }

    const ip = clientIp(request)
    const key = `ministry-login:${ip}:${email}`
    const wait = rateLimit(key, 8, 15 * 60 * 1000)
    if (wait) {
      return NextResponse.json(
        { error: `Trop de tentatives. Réessayez dans ${Math.ceil(wait / 60)} min.` },
        { status: 429, headers: { 'Retry-After': String(wait) } }
      )
    }

    const result = await query(
      `SELECT id, email, password_hash, company_id, role, first_name, last_name
       FROM users WHERE LOWER(email) = $1 ORDER BY id LIMIT 1`,
      [email]
    )
    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Email ou mot de passe incorrect' }, { status: 401 })
    }

    const user = result.rows[0]
    if (!isMinistryRole(user.role)) {
      return NextResponse.json({ error: 'Ce compte n’a pas accès à l’espace Ministère' }, { status: 403 })
    }
    if (!(await verifyPassword(password, user.password_hash))) {
      return NextResponse.json({ error: 'Email ou mot de passe incorrect' }, { status: 401 })
    }
    resetRateLimit(key)

    const token = await createToken({
      userId: user.id,
      email: user.email,
      companyId: user.company_id || null,
      role: user.role,
    })

    const response = NextResponse.json({
      success: true,
      role: user.role,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
      },
    })

    const opts = {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === 'true',
      sameSite: 'lax' as const,
      path: '/',
    }
    response.cookies.set(PORTAL_COOKIE.ministry, token, { ...opts, maxAge: 60 * 60 * 24 * 7 })
    for (const name of Object.values(PORTAL_COOKIE)) {
      if (name !== PORTAL_COOKIE.ministry) response.cookies.set(name, '', { ...opts, maxAge: 0 })
    }
    return response
  } catch (error) {
    console.error('Ministry login error:', error)
    return NextResponse.json({ error: 'Erreur de connexion' }, { status: 500 })
  }
}
