import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X, ArrowRight, Moon, Sun } from "lucide-react";
import { BrandLogo } from "@/src/components/brand/Logo";
import { Button } from "@/src/components/ui/Primitives";
import { PWAInstallButton } from "@/src/components/pwa/PWAInstallButton";
import { useAppearance } from "@/src/lib/theme";
import type { PublicRoute } from "@/src/types";

const NAV_ITEMS: { label: string; route: PublicRoute }[] = [
  { label: "Home", route: "/" },
  { label: "Plans", route: "/plans" },
  { label: "Live Demo", route: "/demo" },
  { label: "Join Online", route: "/join" },
  { label: "Features", route: "/features" },
  { label: "About", route: "/about" },
  { label: "Contact", route: "/contact" },
];

export function PublicLayout({
  route,
  onNavigate,
  children,
}: {
  route: PublicRoute;
  onNavigate: (route: PublicRoute) => void;
  authenticated?: boolean;
  onOpenApp?: () => void;
  children: React.ReactNode;
}) {
  const { theme, toggleTheme } = useAppearance();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLink = (r: PublicRoute) => {
    setMobileMenuOpen(false);
    onNavigate(r);
  };

  return (
    <div className="min-h-screen bg-[#090909] text-white flex flex-col">
      {/* Floating 3-zone header */}
      <header className="sticky top-0 z-40 px-3 sm:px-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 no-print">
        {/* Mobile (< sm): Dedicated top control bar — Appearance, Login, and Menu */}
        <div className="sm:hidden mx-auto max-w-7xl liquid-glass-nav rounded-2xl px-2.5 h-[52px] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
            aria-label={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
            className="h-10 px-2.5 rounded-xl neu-btn inline-flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-[#FBBF24] shrink-0" />
            ) : (
              <Moon className="h-4 w-4 text-[#0F2744] shrink-0" />
            )}
            <span>{theme === "dark" ? "Light" : "Dark"}</span>
          </button>

          <Button
            variant="primary"
            size="sm"
            className="h-10 px-4 min-h-[40px]"
            onClick={() => handleLink("/login")}
          >
            Login
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            className="h-10 px-2.5 rounded-xl neu-btn inline-flex items-center justify-center gap-1.5 text-xs font-medium text-white cursor-pointer shrink-0 whitespace-nowrap"
          >
            {mobileMenuOpen ? <X className="h-4 w-4 shrink-0" /> : <Menu className="h-4 w-4 shrink-0" />}
            <span>{mobileMenuOpen ? "Close" : "Menu"}</span>
          </button>
        </div>

        {/* Tablet & PC (sm+): Single-row 3-zone floating glass header */}
        <div className="hidden sm:flex mx-auto max-w-7xl liquid-glass-nav rounded-2xl px-5 h-16 items-center justify-between gap-4">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => handleLink("/")}
            className="text-left cursor-pointer focus-visible:outline-none min-w-0"
            aria-label="Black Demon Fitness Home"
          >
            <BrandLogo size="sm" />
          </button>

          {/* Zone 2: Primary links */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = route === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleLink(item.route)}
                  className={`px-3.5 py-2 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? "text-white bg-white/[0.08]"
                      : "text-[#A1A1AA] hover:text-white hover:bg-white/[0.04]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme toggle + primary CTA + tablet menu toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
              aria-label={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
              className="h-10 w-10 rounded-xl neu-btn flex items-center justify-center cursor-pointer shrink-0"
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-[#FBBF24]" /> : <Moon className="h-4 w-4 text-[#0F2744]" />}
            </button>
            <PWAInstallButton className="hidden md:inline-flex" />
            <Button
              variant="primary"
              size="sm"
              className="inline-flex min-h-[40px]"
              onClick={() => handleLink("/login")}
            >
              Login
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden h-10 w-10 rounded-xl neu-btn flex items-center justify-center text-white cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Floating glass mobile/tablet menu drawer */}
        <AnimatePresence>
          {mobileMenuOpen ? (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="lg:hidden mx-auto max-w-7xl mt-2 liquid-glass-elevated rounded-2xl p-3 flex flex-col gap-1"
            >
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleLink(item.route)}
                  className={`w-full min-h-[44px] text-left px-4 py-3 rounded-xl text-sm font-medium cursor-pointer transition-colors ${
                    route === item.route
                      ? "bg-[#E32636]/15 text-white border border-[#E32636]/30"
                      : "text-[#D4D4D8] hover:bg-white/5"
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <div className="pt-2 mt-1 border-t border-slate-900/10 dark:border-white/10 space-y-2">
                <PWAInstallButton className="w-full min-h-[44px] justify-center" />
                <Button
                  variant="primary"
                  className="w-full min-h-[44px]"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate("/login");
                  }}
                >
                  Login
                </Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </header>

      {/* Mobile (< sm): Brand lockup centered right below the control bar & directly above the hero */}
      <div className={`sm:hidden px-4 pt-3 pb-2 flex items-center justify-center no-print ${route === "/" ? "hero-dark-zone" : ""}`}>
        <button
          type="button"
          onClick={() => handleLink("/")}
          className="cursor-pointer focus-visible:outline-none"
          aria-label="Black Demon Fitness Home"
        >
          <BrandLogo size="sm" />
        </button>
      </div>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#222222] bg-[#0c0c0c] mt-16 sm:mt-20 pb-safe">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 sm:gap-10">
            <div className="sm:col-span-2">
              <BrandLogo size="md" subtitle="Gym Management Platform" />
              <p className="mt-4 text-sm text-[#A1A1AA] max-w-md leading-relaxed">
                Built for independent gyms and multi-branch strength studios. Manage members, QR check-ins,
                payments, invoices, WhatsApp communication, and biometric-ready access control from one secure
                workspace.
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4D4D8] mb-3">
                Platform
              </h3>
              <ul className="space-y-2.5 text-sm text-[#A1A1AA]">
                <li>
                  <button type="button" onClick={() => onNavigate("/features")} className="hover:text-white cursor-pointer">
                    Features Overview
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate("/about")} className="hover:text-white cursor-pointer">
                    About the Platform
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate("/contact")} className="hover:text-white cursor-pointer">
                    Contact & Inquiries
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate("/login")} className="hover:text-white cursor-pointer">
                    Owner & Staff Sign-In
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4D4D8] mb-3">
                Trust & Legal
              </h3>
              <ul className="space-y-2.5 text-sm text-[#A1A1AA]">
                <li>
                  <button type="button" onClick={() => onNavigate("/privacy")} className="hover:text-white cursor-pointer">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate("/terms")} className="hover:text-white cursor-pointer">
                    Terms of Service
                  </button>
                </li>
                <li className="text-xs text-[#71717A] pt-1">
                  Role-based access · Encrypted passwords · Passkey-ready
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-10 pt-6 border-t border-[#1f1f1f] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#71717A]">
            <span>© {new Date().getFullYear()} Black Demon Fitness. All rights reserved.</span>
            <span>Engineered for real-world gym operations.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
