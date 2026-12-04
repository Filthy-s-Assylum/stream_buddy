"use client"

import * as React from "react"

export function ToastProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}

export const useToast = () => ({
  toast: ({ title, description, variant }: { title: string; description?: string; variant?: "default" | "destructive" }) => {
    console.log("[toast]", variant, title, description)
  },
})
