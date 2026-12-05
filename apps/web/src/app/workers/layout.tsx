import { getSession, getUserById } from "@/lib/auth/session"
import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function WorkersLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession()
  if (!session) redirect("/login")

  const user = await getUserById(session.userId)
  if (!user || user.role !== "admin") redirect("/")

  return children
}
