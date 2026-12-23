import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  AdminNotificationsProvider,
  GlobalNotificationBell,
} from "@/components/dashboard/GlobalNotificationsCenter";
import { MobileNav } from "@/components/dashboard/MobileNav";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { auth } from "@/infrastructure/auth/auth";
import { prisma } from "@/infrastructure/db/prisma";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin | Vita Baby",
  description: "Painel administrativo da Vita Baby",
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headersList = await headers();
  const session = await auth.api.getSession({
    headers: headersList,
  });

  if (!session?.user) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });

  if (user?.role !== "admin") {
    redirect("/portal");
  }

  return (
    <AdminNotificationsProvider>
      <div className="flex min-h-screen bg-[#fbf9f5]">
        {/* Desktop Sidebar */}
        <div className="hidden md:block">
          <Sidebar />
        </div>

        {/* Mobile Navbar */}
        <MobileNav />

        <main className="flex-1 min-w-0 md:ml-[76px] lg:ml-[248px] pt-20 md:pt-5 px-4 sm:px-6 lg:px-8 pb-10 transition-all duration-300">
          <div className="max-w-[1400px] mx-auto w-full min-w-0">
            {/* Global Notification Trigger Bar (Desktop & Tablet) */}
            <div className="hidden md:flex items-center justify-end mb-3 sticky top-3 z-30 pointer-events-none">
              <div className="pointer-events-auto">
                <GlobalNotificationBell
                  showLabel
                  className="px-3.5 py-2 bg-white/95 backdrop-blur-xs border border-[#e4e2de] rounded-full text-slate-700 hover:bg-white hover:text-slate-900 shadow-sm min-h-[40px]"
                />
              </div>
            </div>
            {children}
          </div>
        </main>
      </div>
    </AdminNotificationsProvider>
  );
}
