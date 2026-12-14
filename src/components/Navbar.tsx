import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Activity, MapPin, GitBranch, SlidersHorizontal, BookOpen } from 'lucide-react';

export type NavSectionId =
  | 'section-overview'
  | 'section-blackspot'
  | 'section-risk-flow'
  | 'section-policy'
  | 'section-research';

interface NavItem {
  id: NavSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'section-overview', label: 'Overview', icon: Activity },
  { id: 'section-blackspot', label: 'Blackspot Map', icon: MapPin },
  { id: 'section-risk-flow', label: 'Risk Flow', icon: GitBranch },
  { id: 'section-policy', label: 'Policy Simulator', icon: SlidersHorizontal },
  { id: 'section-research', label: 'Research', icon: BookOpen },
];

export const Navbar: React.FC = () => {
  const [activeId, setActiveId] = useState<NavSectionId>('section-overview');

  useEffect(() => {
    const updateActiveSection = () => {
      const scrollY = window.scrollY;
      // While scrolling through the hero or at top, keep Overview active
      const firstSection = document.getElementById('section-blackspot');
      if (!firstSection || scrollY + 260 < firstSection.offsetTop) {
        setActiveId('section-overview');
        return;
      }

      let current: NavSectionId = 'section-overview';
      const offsetMarker = scrollY + 280;
      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (el && el.offsetTop <= offsetMarker) {
          current = item.id;
        }
      }
      setActiveId(current);
    };

    let rafId = 0;
    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          updateActiveSection();
        });
      }
    };

    updateActiveSection();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const handleNavigate = (id: NavSectionId) => {
    setActiveId(id);
    if (id === 'section-overview') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-3">
      <nav
        aria-label="Primary section navigation"
        className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-slate-700/70 bg-[#0B0F19]/85 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.65)] backdrop-blur-xl"
      >
        {/* Brand Indicator */}
        <div className="hidden items-center gap-2 border-r border-slate-800 px-3 py-1 md:flex">
          <span className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_10px_#EF4444]" />
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-200">
            SafeCorridor
          </span>
        </div>

        <div className="flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeId === item.id;

            return (
              <motion.button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="navbar-active-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-xl border border-red-500/40 bg-gradient-to-r from-red-500/20 via-amber-500/10 to-slate-800/80 shadow-[0_0_16px_rgba(239,68,68,0.22)]"
                  />
                )}
                <Icon
                  className={`relative z-10 h-3.5 w-3.5 ${
                    isActive ? 'text-red-400' : 'text-slate-400'
                  }`}
                />
                <span className="relative z-10 whitespace-nowrap">{item.label}</span>
              </motion.button>
            );
          })}
        </div>
      </nav>
    </header>
  );
};
